# ml/ — modelo de risco de reprovação do Acadly

Esta pasta contém o treinamento do modelo preditivo de risco de reprovação por disciplina. O notebook `modelo_risco.ipynb` baixa os dados, treina e avalia os modelos, e **gera** o arquivo `src/shared/modeloRisco.ts`, usado pelo front-end e pelo servidor.

## Conteúdo

| Arquivo | O que é |
|---|---|
| `modelo_risco.ipynb` | notebook CRISP-DM completo, salvo com as saídas da última execução |
| `requirements.txt` | versões exatas dos pacotes Python usados |
| `metricas.json` | métricas da validação cruzada, comparação de algoritmos, limiares, viés (gerado) |
| `paridade.json` | casos de teste com a probabilidade do scikit-learn (gerado) |
| `figuras/*.png` | figuras usadas no relatório (geradas) |
| `RELATORIO.md` | texto-base para o capítulo "Ciência de dados" do TCC |
| `dados/` | zip do UCI e CSVs extraídos (baixados pelo notebook; fora do git) |
| `.venv/` | ambiente virtual Python (fora do git) |

## Como reproduzir (Windows, a partir da raiz do projeto)

1. Criar o ambiente virtual e instalar as dependências:

   ```powershell
   python -m venv ml\.venv
   ml\.venv\Scripts\python.exe -m pip install -r ml\requirements.txt
   ```

2. Executar o notebook do início ao fim, salvando as saídas no próprio arquivo:

   ```powershell
   ml\.venv\Scripts\python.exe -m jupyter nbconvert --to notebook --execute --inplace ml\modelo_risco.ipynb
   ```

   Na primeira execução o notebook baixa `student+performance.zip` do UCI para `ml/dados/` e imprime o SHA-256 do arquivo. O valor usado no treino atual é `82ae9d66437b9808df42e8c89d2bb179c46e9cfbcf06f38abc1d20b3b747e177`; se for diferente, o UCI mudou o arquivo e os resultados podem mudar.

   A execução regenera `src/shared/modeloRisco.ts`, `ml/metricas.json`, `ml/paridade.json` e as figuras. Nunca edite `modeloRisco.ts` à mão: altere o notebook e execute de novo. Para publicar um modelo diferente, aumente `VERSAO_MODELO` na primeira célula de código (versão atual: `2026.12.2`).

   **Critério de reprovação.** O alvo é definido pela constante `NOTA_CORTE_20` na primeira célula de código. O valor padrão é 12 (G3 < 12 na escala 0-20, ou seja, média abaixo de 6,0, como no Acadly). Se a instituição usar outro critério (por exemplo, 7,0 → `NOTA_CORTE_20 = 14`), altere a constante, aumente `VERSAO_MODELO` e execute o notebook de novo. A seleção de variáveis, os limiares, as figuras e o campo `MODELO.alvo` são recalculados automaticamente; os textos com números fixos (seções de viés e conclusão do notebook e o `RELATORIO.md`) precisam ser revistos à mão.

   **Variáveis por variante.** A seleção de variáveis (seção 5.2 do notebook) decide quais variáveis cada variante usa; a lista final fica em `MODELO.variantes[v].variaveis`. Na versão atual, a variante A usa faltas, horas de estudo e reprovações anteriores, e a variante B usa faltas, reprovações anteriores e nota da P1 (as horas de estudo deixam de ser usadas depois da P1). `preverRisco` aceita sempre os mesmos campos de entrada e ignora os que a variante não usa.

3. Rodar o teste de paridade (TypeScript × scikit-learn):

   ```powershell
   npx vitest run tests/paridade.test.ts
   ```

   O teste confere, para cada caso de `ml/paridade.json`, que a probabilidade calculada por `preverRisco` difere menos de 1e-9 da calculada pelo scikit-learn e que o nível de risco é o mesmo.

Também é possível abrir o notebook de forma interativa com `ml\.venv\Scripts\python.exe -m jupyter lab` (o diretório de trabalho deve ser `ml/` ou a raiz do projeto).

## Uso no app

```ts
import { preverRisco, MODELO } from "@/shared/modeloRisco";

const r = preverRisco({ faltas: 6, horasEstudoSemana: 3.2, reprovacoesAnteriores: 0, notaP1: 5.2 });
// r.modelo: "B" (há nota da P1), r.probabilidade, r.nivel ("baixo" | "medio" | "alto"), r.fatores, r.versao
```

Sem `notaP1` (ou com `null`), a função usa a variante A. Entradas que não são números finitos geram `RangeError`. O objeto `MODELO` é JSON puro e pode ser gravado numa coluna `jsonb` para registrar qual versão do modelo gerou cada previsão.

No Acadly, as entradas vêm da view `vw_variaveis_modelo`: faltas, reprovações anteriores e a nota da P1 são lidas do banco institucional (dados lançados pela faculdade, só leitura para o app) e as horas de estudo vêm das sessões do Pomodoro. O modelo foi treinado e avaliado só com os dados públicos do UCI; nesta versão ele foi validado (paridade e métricas por grupo) e documentado em `RELATORIO.md`. A base fictícia da faculdade serve apenas para a demonstração.
