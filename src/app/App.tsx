// Acadly: decide entre a tela de login e o aplicativo, conforme a sessão.
import { useCallback, useEffect, useState } from "react";
import { BrowserRouter } from "react-router";
import { Toaster } from "sonner";
import { api, ErroApi, EVENTO_SESSAO_EXPIRADA, type Eu } from "@/lib/api";
import { authClient } from "@/lib/auth";
import Entrar from "./Entrar";
import Shell from "./Shell";
import { Carregando, ErroCaixa } from "./ui";

type Estado = "carregando" | "fora" | "dentro" | "erro";

export default function App() {
  const [eu, setEu] = useState<Eu | null>(null);
  const [estado, setEstado] = useState<Estado>("carregando");
  const [aviso, setAviso] = useState<string | null>(null);

  const carregarEu = useCallback(async () => {
    try {
      setEu(await api.get<Eu>("/eu"));
      setEstado("dentro");
    } catch (e) {
      if (e instanceof ErroApi && (e.status === 401 || e.status === 403)) {
        if (e.status === 403) setAviso(e.message);
        setEu(null);
        setEstado("fora");
      } else {
        setAviso(e instanceof Error ? e.message : null);
        setEstado("erro");
      }
    }
  }, []);

  useEffect(() => {
    carregarEu();
  }, [carregarEu]);

  useEffect(() => {
    const expirou = () => {
      setEu(null);
      setEstado("fora");
    };
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, expirou);
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, expirou);
  }, []);

  const sair = async () => {
    await authClient.signOut().catch(() => {});
    setEu(null);
    setAviso(null);
    setEstado("fora");
    window.history.replaceState(null, "", "/");
  };

  return (
    <div className="min-h-dvh bg-[#F5F3FF] text-slate-800" style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <Toaster position="top-center" richColors closeButton />
      {estado === "carregando" && <div className="pt-24"><Carregando texto="Abrindo o Acadly…" /></div>}
      {estado === "erro" && (
        <div className="max-w-md mx-auto pt-24 px-4">
          <ErroCaixa erro={aviso ?? "Não consegui falar com o servidor."} tentar={carregarEu} />
        </div>
      )}
      {estado === "fora" && <Entrar aviso={aviso} aoEntrar={() => { setAviso(null); carregarEu(); }} />}
      {estado === "dentro" && eu && (
        <BrowserRouter>
          <Shell eu={eu} recarregarEu={carregarEu} sair={sair} />
        </BrowserRouter>
      )}
    </div>
  );
}
