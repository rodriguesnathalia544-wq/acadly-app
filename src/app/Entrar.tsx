// Login e cadastro: só e-mail, nome e senha. Todo cadastro começa como estudante.
import { useEffect, useState } from "react";
import { BarChart3, Bell, Eye, EyeOff, GraduationCap, MapPin, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { authClient, mensagemDeLogin } from "@/lib/auth";
import { Botao, Campo, cx } from "./ui";

type ContaDemo = { email: string; nome: string; descricao: string };

export default function Entrar({ aviso, aoEntrar }: { aviso: string | null; aoEntrar: () => void }) {
  const [modo, setModo] = useState<"entrar" | "cadastrar">("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(aviso);
  const [enviando, setEnviando] = useState(false);
  const [demo, setDemo] = useState<{ senha?: string; contas: ContaDemo[] }>({ contas: [] });

  useEffect(() => {
    api.get("/demo").then(setDemo).catch(() => {});
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (modo === "cadastrar" && nome.trim().length < 2) return setErro("Informe seu nome.");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    setEnviando(true);
    const r = modo === "entrar"
      ? await authClient.signIn.email({ email: email.trim(), password: senha })
      : await authClient.signUp.email({ name: nome.trim(), email: email.trim(), password: senha });
    setEnviando(false);
    if (r.error) return setErro(mensagemDeLogin(r.error));
    aoEntrar();
  };

  const usarDemo = (c: ContaDemo) => {
    setModo("entrar");
    setEmail(c.email);
    setSenha(demo.senha ?? "");
    setErro(null);
  };

  return (
    <div className="min-h-dvh md:grid md:grid-cols-2">
      {/* Apresentação (no celular vira um cabeçalho curto) */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-800 to-violet-700 text-white px-6 pt-10 pb-8 md:p-12 md:flex md:flex-col md:justify-center">
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10" />
        <div className="absolute right-10 -bottom-24 w-56 h-56 rounded-full bg-violet-400/20" />
        <div className="relative max-w-md">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center"><GraduationCap size={20} /></div>
            <span className="text-2xl font-extrabold tracking-tight">Acadly</span>
          </div>
          <h1 className="mt-5 text-2xl md:text-4xl font-extrabold leading-tight">Seu semestre organizado num só lugar.</h1>
          <p className="mt-3 text-white/85 text-sm md:text-base">Aulas, prazos, avisos da turma e um painel que estima seu risco de reprovação com um modelo treinado em dados reais.</p>
          <ul className="hidden md:grid gap-3 mt-8 text-sm text-white/90">
            {[
              [BarChart3, "Dashboard com faltas, médias e risco por disciplina"],
              [Bell, "Avisos publicados uma vez pelo representante, para a turma toda"],
              [Sparkles, "Assistente que responde com seus dados e os slides dos professores"],
              [MapPin, "Reserva de salas e laboratórios sem conflito de horário"],
            ].map(([Icone, texto]) => (
              <li key={texto as string} className="flex gap-3 items-center">
                <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0"><Icone size={16} /></span>
                {texto as string}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Formulário */}
      <div className="flex items-start md:items-center justify-center px-4 py-6 md:p-12">
        <div className="w-full max-w-sm">
          <div className="flex bg-white rounded-xl p-1 border border-slate-200 shadow-sm mb-5" role="tablist">
            {(["entrar", "cadastrar"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={modo === m} onClick={() => { setModo(m); setErro(null); }}
                className={cx("flex-1 text-sm font-bold py-2 rounded-lg transition-all", modo === m ? "bg-indigo-600 text-white shadow" : "text-slate-600")}>
                {m === "entrar" ? "Entrar" : "Criar conta"}
              </button>
            ))}
          </div>

          <form onSubmit={enviar} className="space-y-3" noValidate>
            {modo === "cadastrar" && (
              <Campo rotulo="Nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required maxLength={100} placeholder="Como você quer ser chamado" />
            )}
            <Campo rotulo="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="voce@exemplo.com" />
            <div className="relative">
              <Campo rotulo="Senha" type={verSenha ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)}
                autoComplete={modo === "entrar" ? "current-password" : "new-password"} required minLength={8} maxLength={72}
                dica={modo === "cadastrar" ? "Pelo menos 8 caracteres." : undefined} />
              <button type="button" onClick={() => setVerSenha((v) => !v)} aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}
                className="absolute right-2 top-[26px] p-1.5 text-slate-600 hover:text-slate-800">
                {verSenha ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {erro && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2" role="alert">{erro}</p>}
            <Botao type="submit" className="w-full" carregando={enviando}>{modo === "entrar" ? "Entrar" : "Criar minha conta"}</Botao>
            {modo === "cadastrar" && (
              <p className="text-xs text-slate-600 leading-relaxed">
                Toda conta nova começa como estudante. Se você é professor, peça o perfil de professor em Perfil depois de entrar; o administrador valida.
              </p>
            )}
          </form>

          {demo.contas.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-bold text-slate-700 mb-2">Contas de demonstração{demo.senha ? ` · senha ${demo.senha}` : ""}</p>
              <div className="grid gap-2">
                {demo.contas.map((c) => (
                  <button key={c.email} onClick={() => usarDemo(c)}
                    className="text-left bg-white border border-slate-200 hover:border-indigo-300 rounded-xl px-3 py-2 transition-colors">
                    <span className="block text-sm font-semibold text-slate-800">{c.nome}</span>
                    <span className="block text-xs text-slate-600">{c.descricao} · {c.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
