// Moldura do aplicativo. No celular: cabeçalho e barra de abas embaixo.
// No tablet e no computador: menu lateral fixo e conteúdo largo.
import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router";
import {
  BarChart3, Bell, Calendar, CheckSquare, ChevronLeft, GraduationCap, Home, LayoutGrid, LogOut, MapPin,
  MessageSquare, Phone, School, Shield, User, Users,
} from "lucide-react";
import { api, type Eu } from "@/lib/api";
import { dataExtenso, iniciais } from "@/lib/formato";
import { Carregando, cx } from "./ui";
import Inicio from "./telas/Inicio";
import Tarefas from "./telas/Tarefas";
import Agenda from "./telas/Agenda";
import Alertas from "./telas/Alertas";
import Mais from "./telas/Mais";
import Assistente from "./telas/Assistente";
import Horas from "./telas/Horas";
import Reservas from "./telas/Reservas";
import Contatos from "./telas/Contatos";
import Turmas from "./telas/Turmas";
import Perfil from "./telas/Perfil";
import Professor from "./telas/Professor";

// Telas pesadas (gráficos) só são baixadas quando abertas.
const Dashboard = lazy(() => import("./telas/Dashboard"));
const Admin = lazy(() => import("./telas/Admin"));

export type ItemMenu = { rota: string; rotulo: string; descricao: string; icone: React.ElementType; cor: string };

// Telas de cada papel. "cor" é o gradiente do cabeçalho daquela tela.
// Reserva de espaços é só do professor; o administrador tem só Administração e Perfil.
export function menuDo(eu: Eu): ItemMenu[] {
  const agenda: ItemMenu = { rota: "/agenda", rotulo: "Agenda", descricao: "Calendário da faculdade e seus compromissos", icone: Calendar, cor: "from-slate-700 to-slate-600" };
  const alertas: ItemMenu = { rota: "/alertas", rotulo: "Alertas", descricao: "Avisos da turma e notificações", icone: Bell, cor: "from-rose-700 to-rose-600" };
  const contatos: ItemMenu = { rota: "/contatos", rotulo: "Guia de contatos", descricao: "Secretaria, coordenação e mais", icone: Phone, cor: "from-orange-800 to-orange-700" };
  const perfil: ItemMenu = { rota: "/perfil", rotulo: "Perfil e privacidade", descricao: "Seus dados e a LGPD", icone: User, cor: "from-slate-700 to-slate-600" };
  if (eu.papel === "professor") {
    return [
      { rota: "/", rotulo: "Minhas turmas", descricao: "Materiais, avisos e números da turma", icone: School, cor: "from-teal-800 to-teal-700" },
      agenda, alertas,
      { rota: "/reservas", rotulo: "Reserva de espaços", descricao: "Pedir sala ou laboratório à instituição", icone: MapPin, cor: "from-blue-700 to-blue-600" },
      contatos, perfil,
    ];
  }
  if (eu.papel === "administrador") {
    return [
      { rota: "/", rotulo: "Administração", descricao: "Contas, LGPD, auditoria e base do assistente", icone: Shield, cor: "from-slate-800 to-slate-600" },
      perfil,
    ];
  }
  return [
    { rota: "/", rotulo: "Início", descricao: "Seu dia na faculdade", icone: Home, cor: "from-indigo-700 to-indigo-600" },
    { rota: "/dashboard", rotulo: "Meu Dashboard", descricao: "Faltas, notas, risco e resumos", icone: BarChart3, cor: "from-indigo-900 to-violet-700" },
    { rota: "/tarefas", rotulo: "Tarefas e Pomodoro", descricao: "Prazos e sessões de foco", icone: CheckSquare, cor: "from-indigo-700 to-indigo-600" },
    agenda, alertas,
    { rota: "/assistente", rotulo: "Assistente", descricao: "Pergunte sobre aulas, provas e matérias", icone: MessageSquare, cor: "from-violet-700 to-violet-600" },
    { rota: "/horas", rotulo: "Horas complementares", descricao: "Homologadas pela faculdade", icone: GraduationCap, cor: "from-emerald-800 to-emerald-700" },
    { rota: "/turmas", rotulo: "Minhas turmas", descricao: "Matrículas registradas pela faculdade", icone: Users, cor: "from-indigo-700 to-indigo-600" },
    contatos, perfil,
  ];
}

// Abas da barra inferior no celular (o resto fica em "Mais").
function abasDo(eu: Eu, menu: ItemMenu[]) {
  const pegar = (...rotas: string[]) => rotas.map((r) => menu.find((m) => m.rota === r)!).filter(Boolean);
  const curtas: Record<string, string> = { "/": eu.papel === "estudante" ? "Início" : eu.papel === "professor" ? "Turmas" : "Admin", "/tarefas": "Tarefas", "/perfil": "Perfil" };
  if (eu.papel === "administrador") return pegar("/", "/perfil").map((m) => ({ ...m, rotulo: curtas[m.rota] ?? m.rotulo }));
  const lista = eu.papel === "estudante" ? pegar("/", "/tarefas", "/agenda", "/alertas") : pegar("/", "/agenda", "/alertas");
  return [...lista.map((m) => ({ ...m, rotulo: curtas[m.rota] ?? m.rotulo })),
    { rota: "/mais", rotulo: "Mais", descricao: "", icone: LayoutGrid, cor: "from-slate-700 to-slate-600" }];
}

export default function Shell({ eu, recarregarEu, sair }: { eu: Eu; recarregarEu: () => void; sair: () => void }) {
  const local = useLocation();
  const navegar = useNavigate();
  const menu = menuDo(eu);
  const abas = abasDo(eu, menu);
  const [naoLidos, setNaoLidos] = useState(0);

  useEffect(() => {
    api.get<{ nao_lidos: number }>("/alertas/contagem").then((r) => setNaoLidos(r.nao_lidos)).catch(() => {});
    window.scrollTo({ top: 0 });
  }, [local.pathname]);

  const atual = menu.find((m) => m.rota === local.pathname) ?? (local.pathname === "/mais"
    ? { rotulo: "Mais recursos", cor: "from-slate-700 to-slate-600", descricao: "" } as ItemMenu : menu[0]);
  const ehAba = abas.some((a) => a.rota === local.pathname);
  const subtitulo = local.pathname === "/" && eu.papel === "estudante" ? dataExtenso() : atual.descricao;

  return (
    <div className="min-h-dvh md:flex">
      {/* Menu lateral (tablet e computador) */}
      <aside className="hidden md:flex md:flex-col md:w-64 lg:w-72 bg-white border-r border-slate-200 sticky top-0 h-dvh flex-shrink-0">
        <div className="px-5 py-5 flex items-center gap-2 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center"><GraduationCap size={18} className="text-white" /></div>
          <div>
            <p className="font-extrabold text-slate-900 leading-none">Acadly</p>
            <p className="text-[11px] text-slate-600 mt-0.5">{eu.periodo ? `Período ${eu.periodo}${eu.semana ? ` · semana ${eu.semana}` : ""}` : "Hub acadêmico"}</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Menu principal">
          {menu.map((m) => (
            <NavLink key={m.rota} to={m.rota} end
              className={({ isActive }) => cx("flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                isActive ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50")}>
              <m.icone size={18} />
              <span className="flex-1">{m.rotulo}</span>
              {m.rota === "/alertas" && naoLidos > 0 && <span className="text-[11px] font-bold bg-rose-600 text-white rounded-full px-1.5 min-w-5 text-center">{naoLidos}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-100">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-800 font-bold text-sm flex items-center justify-center">{iniciais(eu.nome)}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800 truncate">{eu.nome}</p>
              <p className="text-[11px] text-slate-600 truncate">{rotuloPapel(eu)}</p>
            </div>
            <button onClick={sair} aria-label="Sair" title="Sair" className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Cabeçalho */}
        <header className={cx("bg-gradient-to-r text-white sticky top-0 z-30 shadow-sm", atual.cor)}>
          <div className="mx-auto w-full max-w-6xl px-4 md:px-8 pt-[max(env(safe-area-inset-top),14px)] pb-4 flex items-center gap-3">
            {!ehAba && (
              <button onClick={() => (window.history.length > 1 ? navegar(-1) : navegar("/mais"))} aria-label="Voltar"
                className="md:hidden -ml-1 p-1 text-white/80 hover:text-white"><ChevronLeft size={22} /></button>
            )}
            <div className="flex-1 min-w-0">
              {local.pathname === "/" && eu.papel === "estudante" ? (
                <>
                  <p className="text-white/90 text-xs">{subtitulo.charAt(0).toUpperCase() + subtitulo.slice(1)}</p>
                  <h1 className="font-bold text-lg leading-tight">Hub Acadêmico</h1>
                </>
              ) : (
                <>
                  <h1 className="font-bold text-base md:text-lg leading-tight">{atual.rotulo}</h1>
                  {subtitulo && <p className="text-white/90 text-xs">{subtitulo}</p>}
                </>
              )}
            </div>
            <NavLink to="/perfil" aria-label="Perfil" className="md:hidden w-9 h-9 rounded-full bg-white/20 border-2 border-white/30 flex items-center justify-center text-xs font-bold">
              {iniciais(eu.nome)}
            </NavLink>
          </div>
        </header>

        <main className="flex-1 pb-28 md:pb-10">
          <div className="mx-auto w-full max-w-6xl px-4 md:px-8 py-4 md:py-6">
            <Suspense fallback={<Carregando />}>
            <Routes>
              {eu.papel === "estudante" && (
                <>
                  <Route path="/" element={<Inicio eu={eu} />} />
                  <Route path="/tarefas" element={<Tarefas />} />
                  <Route path="/dashboard" element={<Dashboard eu={eu} />} />
                  <Route path="/assistente" element={<Assistente eu={eu} />} />
                  <Route path="/horas" element={<Horas />} />
                  <Route path="/turmas" element={<Turmas eu={eu} />} />
                </>
              )}
              {eu.papel === "professor" && (
                <>
                  <Route path="/" element={<Professor eu={eu} />} />
                  <Route path="/reservas" element={<Reservas />} />
                </>
              )}
              {eu.papel === "administrador" && <Route path="/" element={<Admin eu={eu} />} />}
              {eu.papel !== "administrador" && (
                <>
                  <Route path="/agenda" element={<Agenda eu={eu} />} />
                  <Route path="/alertas" element={<Alertas eu={eu} aoLer={setNaoLidos} />} />
                  <Route path="/contatos" element={<Contatos />} />
                  <Route path="/mais" element={<Mais eu={eu} menu={menu} sair={sair} />} />
                </>
              )}
              <Route path="/perfil" element={<Perfil eu={eu} sair={sair} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </div>
        </main>

        {/* Barra de abas (celular) */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]" aria-label="Abas">
          <div className="flex items-center justify-around px-2 py-1.5">
            {abas.map((a) => (
              <NavLink key={a.rota} to={a.rota} end
                className={({ isActive }) => cx("relative flex flex-col items-center gap-0.5 px-3 py-1 min-w-14", isActive ? "text-indigo-700" : "text-slate-600")}>
                {({ isActive }) => (
                  <>
                    {a.rota === "/alertas" && naoLidos > 0 && (
                      <span className="absolute -top-0.5 right-2 text-[10px] font-bold bg-rose-600 text-white rounded-full px-1 min-w-4 text-center leading-4">{naoLidos > 9 ? "9+" : naoLidos}</span>
                    )}
                    <a.icone size={21} />
                    <span className="text-[11px] font-semibold">{a.rotulo}</span>
                    {isActive && <span className="absolute -bottom-1.5 w-5 h-0.5 bg-indigo-600 rounded-full" />}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function rotuloPapel(eu: Eu) {
  if (eu.papel === "administrador") return "Administrador do Acadly";
  if (eu.papel === "professor") return "Professor";
  return `Estudante${eu.curso ? ` · ${eu.curso}` : ""}`;
}
