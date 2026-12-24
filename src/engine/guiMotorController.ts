// engine/guiMotorController.ts
// Emulador y Controlador de Acciones Guiadas Visio-Motoras

import { virtualHandAgent } from "./virtualHandAgent";
import { ownerFetch } from "../utils/ownerSessionBridge";

export class GuiMotorController {
  private isBusy: boolean = false;

  constructor() {}

  /**
   * Ejecuta una interacción visual completa (Mover puntero -> Resaltar -> Clicar)
   */
  public async executeClick(targetX: number, targetY: number, label: string = "GUI Target"): Promise<boolean> {
    if (this.isBusy) return false;
    this.isBusy = true;

    try {
      // 1. Mover puntero cybernético suavemente
      await virtualHandAgent.moveToCoordinates(targetX, targetY, label, 600);
      await new Promise(r => setTimeout(r, 150));

      // 2. Ejecutar clic visual y sintético en DOM/Backend
      const success = await virtualHandAgent.clickCurrentPosition();

      // 3. Notificar a endpoint backend para sincronizar auditoría de acciones GUI
      try {
        await ownerFetch("/api/system/gui/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "click",
            x: Math.round(targetX),
            y: Math.round(targetY),
            label
          })
        });
      } catch (e) {
        // Backend audit endpoint fallback
      }

      this.isBusy = false;
      return success;
    } catch (err) {
      this.isBusy = false;
      return false;
    }
  }

  /**
   * Escribe texto en el elemento activo o localizado
   */
  public async typeText(text: string, targetQuery?: string): Promise<boolean> {
    if (targetQuery) {
      await virtualHandAgent.moveToAndClickTarget(targetQuery, 500);
    }

    try {
      await ownerFetch("/api/system/gui/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "type",
          textInput: text,
          targetQuery: targetQuery || "active_input"
        })
      });
      return true;
    } catch (e) {
      return false;
    }
  }
}

export const guiMotorController = new GuiMotorController();
