// Guia de contatos institucionais (mantido pelo administrador).
import { useState } from "react";
import { Clock, Mail, Phone, Search, User } from "lucide-react";
import { useDados } from "@/lib/usarDados";
import { Card, Carregando, ErroCaixa, Vazio } from "../ui";

type Contato = { id: number; nome: string; setor: string; telefone: string | null; ramal: string | null; email: string | null; horario: string | null };
const semAcento = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function Contatos() {
  const { dados, erro, carregando, recarregar } = useDados<Contato[]>("/contatos");
  const [busca, setBusca] = useState("");
  if (carregando && !dados) return <Carregando />;
  if (erro || !dados) return <ErroCaixa erro={erro ?? "Sem dados."} tentar={recarregar} />;
  const lista = dados.filter((c) => semAcento(`${c.nome} ${c.setor}`).includes(semAcento(busca)));
  return (
    <div className="space-y-3">
      <div className="bg-white rounded-2xl border border-slate-300 flex items-center gap-2 px-3 md:max-w-md">
        <Search size={15} className="text-slate-500 flex-shrink-0" />
        <input className="flex-1 py-2.5 text-sm text-slate-800 outline-none bg-transparent placeholder:text-slate-500" aria-label="Buscar contato"
          placeholder="Buscar setor ou nome…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      {lista.length === 0 && <Card><Vazio titulo="Nada encontrado" texto="Tente outro nome ou setor." /></Card>}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {lista.map((c) => (
          <Card key={c.id} className="p-3.5">
            <div className="flex items-start gap-3 mb-2">
              <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center flex-shrink-0"><User size={17} className="text-orange-700" /></div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-800 text-sm leading-tight">{c.nome}</p>
                <span className="bg-orange-100 text-orange-800 text-[11px] px-2 py-0.5 rounded-full font-semibold">{c.setor}</span>
              </div>
            </div>
            <div className="ml-[52px] space-y-1.5 text-xs text-slate-700">
              {c.telefone && <a href={`tel:${c.telefone.replace(/\D/g, "")}`} className="flex items-center gap-2 hover:text-indigo-700"><Phone size={12} className="text-slate-500" />{c.telefone}{c.ramal ? ` · ramal ${c.ramal}` : ""}</a>}
              {c.email && <a href={`mailto:${c.email}`} className="flex items-center gap-2 hover:text-indigo-700"><Mail size={12} className="text-slate-500" />{c.email}</a>}
              {c.horario && <p className="flex items-center gap-2"><Clock size={12} className="text-slate-500" />{c.horario}</p>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
