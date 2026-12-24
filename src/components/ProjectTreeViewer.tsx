import React, { useState, useEffect } from "react";
import { Folder, File, ChevronRight, ChevronDown, HardDrive, RefreshCw, Eye } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface TreeItem {
  name: string;
  path: string;
  type: 'file' | 'dir';
  children?: TreeItem[];
}

interface ProjectTreeViewerProps {
  onSelectFile?: (path: string) => void;
  isAdmin: boolean;
}

export const ProjectTreeViewer: React.FC<ProjectTreeViewerProps> = ({ onSelectFile, isAdmin }) => {
  const [tree, setTree] = useState<TreeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set(["src"]));

  const fetchTree = async () => {
    setLoading(true);
    try {
      const res = await ownerFetch("/api/system/tree");
      const data = await res.json();
      setTree(data);
    } catch (e) {
      console.error("Error fetching tree:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTree();
  }, []);

  const toggleFolder = (path: string) => {
    const next = new Set(expandedFolders);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setExpandedFolders(next);
  };

  const renderItem = (item: TreeItem, level: number) => {
    const isExpanded = expandedFolders.has(item.path);
    const isDir = item.type === 'dir';

    return (
      <div key={item.path} className="select-none">
        <div 
          onClick={() => isDir ? toggleFolder(item.path) : onSelectFile?.(item.path)}
          className={`flex items-center gap-2 py-1.5 px-2 rounded-lg cursor-pointer transition-all group ${
            isAdmin ? "hover:bg-emerald-500/10" : "hover:bg-slate-800/50"
          }`}
          style={{ paddingLeft: `${level * 16 + 8}px` }}
        >
          {isDir ? (
            <>
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
              <Folder className={`w-4 h-4 ${isExpanded ? "text-emerald-400" : "text-emerald-600"}`} />
            </>
          ) : (
            <>
              <div className="w-3.5" />
              <File className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 transition-colors" />
            </>
          )}
          <span className={`text-[11px] font-mono ${isDir ? "font-bold text-slate-300" : "text-slate-400 group-hover:text-slate-200"}`}>
            {item.name}
          </span>
          {!isDir && isAdmin && (
            <div className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
              <Eye className="w-3 h-3 text-emerald-500" />
            </div>
          )}
        </div>
        
        <AnimatePresence>
          {isDir && isExpanded && item.children && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              {item.children.map(child => renderItem(child, level + 1))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div className="bg-slate-950/50 border border-slate-800 rounded-xl overflow-hidden shadow-inner flex flex-col h-full">
      <div className="bg-slate-900/80 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Infraestructura Real</span>
        </div>
        <button 
          onClick={fetchTree}
          className="p-1 hover:bg-slate-800 rounded-md transition-colors"
          title="Refrescar Árbol"
        >
          <RefreshCw className={`w-3 h-3 text-slate-500 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
      
      <div className="p-2 overflow-y-auto max-h-[500px] scrollbar-thin scrollbar-thumb-slate-800">
        {loading && tree.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-6 h-6 text-emerald-500/30 animate-spin" />
            <span className="text-[10px] text-slate-600 font-bold uppercase">Mapeando Directorios...</span>
          </div>
        ) : (
          tree.map(item => renderItem(item, 0))
        )}
      </div>
    </div>
  );
};
