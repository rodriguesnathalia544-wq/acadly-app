// "Mais" (celular): todos os recursos que não cabem na barra de abas.
import { Link } from "react-router";
import { ChevronRight, LogOut } from "lucide-react";
import type { Eu } from "@/lib/api";
import type { ItemMenu } from "../Shell";
import { Card } from "../ui";

const fundos = ["bg-violet-600", "bg-indigo-600", "bg-emerald-600", "bg-blue-600", "bg-orange-600", "bg-teal-600", "bg-slate-700", "bg-rose-600"];

export default function Mais({ eu, menu, sair }: { eu: Eu; menu: ItemMenu[]; sair: () => void }) {
  const naBarra = eu.papel === "estudante" ? ["/", "/tarefas", "/agenda", "/alertas"] : ["/", "/agenda", "/alertas"];
  const itens = menu.filter((m) => !naBarra.includes(m.rota));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {itens.map((f, i) => (
          <Link key={f.rota} to={f.rota} className="bg-white rounded-2xl p-4 border border-slate-200 hover:border-indigo-300 hover:shadow-sm transition-all">
            <div className={`w-10 h-10 rounded-xl ${fundos[i % fundos.length]} flex items-center justify-center mb-2`}><f.icone size={19} className="text-white" /></div>
            <p className="font-bold text-slate-800 text-sm">{f.rotulo}</p>
            <p className="text-slate-600 text-xs mt-0.5">{f.descricao}</p>
          </Link>
        ))}
      </div>
      <Card>
        <button onClick={sair} className="w-full p-3.5 flex items-center gap-3 text-left">
          <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center"><LogOut size={17} className="text-rose-600" /></div>
          <span className="flex-1 text-sm font-semibold text-slate-800">Sair da conta</span>
          <ChevronRight size={16} className="text-slate-500" />
        </button>
      </Card>
      <div className="bg-gradient-to-r from-indigo-600 to-violet-600 rounded-2xl p-4 text-white">
        <p className="font-bold text-sm">Acadly</p>
        <p className="text-white/85 text-xs mt-0.5">Versão 2.0 · TCC Sistemas de Informação · UNIP 2026</p>
        <p className="text-white/80 text-xs mt-2 leading-relaxed">Bianca Leal Herrador · Leticia Vital Gomes · Nathalia Bolognese Rodrigues<br />Orientador: Prof. Ricardo Rodrigues</p>
      </div>
    </div>
  );
}
