// QNSS FSS — Comando de auditoría de la memoria.
//   node auditar.js             → verifica la cadena y compara la base contra ella
//   node auditar.js --adoptar   → registra como línea base las filas que existían sin huella
//   node auditar.js --anclar    → deja la cabeza de la cadena en la memoria de axioma
import { migrarMemoria, auditar } from './memoria.js';
import { cabeza, anclar } from './auditoria.js';

migrarMemoria();
const adoptar = process.argv.includes('--adoptar');
const inf = auditar({ adoptar });
const c = cabeza();

console.log(`cadena : ${inf.cadena.ok ? 'OK' : 'ROTA'} · ${inf.cadena.n} eventos · ${inf.cadena.mensaje}`);
console.log(`cabeza : n=${c.n} hash=${c.hash.slice(0, 16)}…  (anótala fuera del teléfono)`);
if (!inf.cadena.ok) process.exit(2);
console.log(`base   : ${inf.nodos} nodos · ${inf.mensajes} mensajes`);
if (inf.ok) {
  console.log('estado : TODO COINCIDE con la cadena');
} else {
  console.log('estado : HAY DIFERENCIAS');
  for (const [k, v] of Object.entries(inf.problemas)) {
    console.log(`  - ${k}: ${v.length}  (${v.slice(0, 3).join(', ')}${v.length > 3 ? ', …' : ''})`);
  }
  if (!adoptar && (inf.problemas.nodos_sin_huella || inf.problemas.mensajes_sin_huella)) {
    console.log('  Si son datos anteriores a la auditoría: node auditar.js --adoptar');
  }
}
if (process.argv.includes('--anclar')) console.log(anclar());
process.exit(inf.ok ? 0 : 3);
