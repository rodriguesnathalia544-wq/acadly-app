// Hook que busca um endereço da API e guarda carregando / erro / dados.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, mensagemDeErro } from "./api";

export function useDados<T = any>(caminho: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(caminho !== null);
  const ultimo = useRef(0);

  const recarregar = useCallback(async () => {
    if (caminho === null) return;
    const pedido = ++ultimo.current;
    setCarregando(true);
    try {
      const r = await api.get<T>(caminho);
      if (pedido === ultimo.current) {
        setDados(r);
        setErro(null);
      }
    } catch (e) {
      if (pedido === ultimo.current) setErro(mensagemDeErro(e));
    } finally {
      if (pedido === ultimo.current) setCarregando(false);
    }
  }, [caminho]);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  return { dados, erro, carregando, recarregar, setDados };
}
