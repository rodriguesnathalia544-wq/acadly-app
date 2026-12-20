# Ciência de dados: modelo preditivo de risco de reprovação

Texto-base para o capítulo "Ciência de dados" do TCC do Acadly. Todos os números vêm de `ml/modelo_risco.ipynb` (execução salva no próprio notebook) e de `ml/metricas.json`; as figuras estão em `ml/figuras/`. Modelo versão **2026.12.2**.

## 1. Metodologia

O desenvolvimento seguiu o CRISP-DM (*Cross-Industry Standard Process for Data Mining*; CHAPMAN et al., 2000), com as fases de entendimento do negócio, entendimento dos dados, preparação, modelagem, avaliação e implantação. Todas as fases estão em um único notebook Jupyter, executável do início ao fim, com semente aleatória fixa (42), o que torna o resultado reproduzível. O modelo foi construído com scikit-learn (PEDREGOSA et al., 2011), versão 1.10.0.

## 2. Entendimento do negócio

O Acadly avisa o aluno quando ele corre risco de reprovar em uma disciplina, a tempo de mudar a rotina de estudo. A primeira versão usava regras fixas; a banca solicitou um modelo preditivo treinado com dados reais.

**Definição do alvo.** O Acadly usa 6,0 como média mínima de aprovação em todas as telas (por exemplo, "precisa de X nas avaliações que faltam para fechar 6,0"), e os dados de demonstração marcam uma disciplina como reprovada quando a média final fica abaixo de 6. Por coerência, o modelo prevê **reprovação = nota final abaixo de 6,0**, que no conjunto de dados (escala de 0 a 20) corresponde a **G3 < 12**. O corte é uma constante do notebook (`NOTA_CORTE_20`), para que possa ser ajustado ao critério de outra instituição. O critério oficial das escolas portuguesas de origem dos dados é 10 em 20; com ele, a taxa de reprovação seria de 17,9 %, contra 48,5 % com o corte de 12.

Por exigência de minimização de dados (LGPD, art. 6.º, III), o app usa apenas quatro informações por aluno e disciplina: faltas, horas de estudo por semana, reprovações anteriores e, quando existe, a nota da P1. As faltas, as reprovações anteriores e a nota da P1 são lidas do sistema acadêmico da faculdade (no protótipo, o banco institucional representado, que o Acadly só consulta); as horas de estudo vêm das sessões que o próprio estudante registra no Pomodoro do Acadly. Daí as duas variantes do modelo:

- **Variante A** (início do semestre, antes da P1);
- **Variante B** (depois da P1, com a nota da P1).

As variáveis efetivamente usadas por cada variante foram definidas por seleção de variáveis (seção 6.2).

Como deixar de avisar um aluno que vai reprovar custa mais do que um alarme falso, o critério principal na definição dos níveis de risco é o **recall**. Como o aluno vê o percentual, as probabilidades também precisam ser bem calibradas.

## 3. Entendimento dos dados

Usamos o conjunto *Student Performance* do UCI Machine Learning Repository (CORTEZ, 2008), descrito por Cortez e Silva (2008), com licença CC BY 4.0 (ver nota nas referências). Os dados vêm de duas escolas secundárias públicas de Portugal (Gabriel Pereira e Mousinho da Silveira), coletados em boletins e questionários, e estão em dois arquivos: Matemática (`student-mat.csv`, 395 registros) e Português (`student-por.csv`, 649 registros). O arquivo baixado tem SHA-256 `82ae9d66437b9808df42e8c89d2bb179c46e9cfbcf06f38abc1d20b3b747e177`.

Cada linha é um aluno em uma disciplina, a mesma granularidade do Acadly. Juntamos os dois arquivos (1.044 registros). Segundo o UCI, 382 alunos aparecem nos dois arquivos; eles foram identificados pela chave `school, sex, age, address, famsize, Pstatus, Medu, Fedu, Mjob, Fjob, reason, nursery, internet`, resultando em 662 identidades distintas.

Com o alvo G3 < 12, a taxa de reprovação na base bruta é de 59,0 % em Matemática e 46,4 % em Português (figura 1). A taxa de reprovação cresce com o número de reprovações anteriores e cai com o tempo de estudo (figura 2).

![Figura 1 — Distribuição da nota final](figuras/01_distribuicao_g3.png)

![Figura 2 — Taxa de reprovação por reprovações anteriores e tempo de estudo](figuras/02_taxa_reprovacao_por_variavel.png)

## 4. Preparação dos dados

### 4.1 Artefato dos registros com G3 = 0

Há 53 registros com G3 = 0 (38 em Matemática e 15 em Português). São alunos que não fizeram a avaliação final. **Todos os 53 têm zero faltas registradas**, contra 38,8 % dos aprovados (G3 ≥ 12) e 22,5 % dos reprovados com nota entre 1 e 11. Como esses registros contam como reprovação, eles fazem o modelo associar "zero faltas" a reprovar. Na regressão logística da variante A, o coeficiente padronizado das faltas cai de 0,347 para 0,253 quando esses registros são mantidos, e a média de faltas dos reprovados cai de 5,9 para 5,3 (figura 3).

**Decisão:** excluir os 53 registros com G3 = 0. A base final tem **991 registros** de 647 identidades, com **481 reprovações (taxa de 48,5 %)**. O modelo passa a estimar o risco de reprovar entre quem chega à avaliação final; o abandono não é modelado.

![Figura 3 — Efeito do artefato G3 = 0](figuras/03_faltas_artefato_g3_zero.png)

### 4.2 Mapeamento das variáveis

| Variável no Acadly | Origem no UCI | Transformação |
|---|---|---|
| Faltas na disciplina (`faltas`) | `absences` | valor bruto, com teto no percentil 95 do treino (16 faltas no modelo final) |
| Horas de estudo por semana (`horasEstudoSemana`) | `studytime` | 1 → 1 h; 2 → 3,5 h; 3 → 7,5 h; 4 → 12 h (ponto médio de cada faixa) |
| Reprovações anteriores (`reprovacoesAnteriores`) | `failures` | 0 a 3 (3 = três ou mais) |
| Nota da P1 (`notaP1`) | `G1` | G1 / 2, para a escala de 0 a 10 |

Sexo (`sex`) e idade (`age`) **não** são entradas do modelo; servem apenas para a verificação de viés.

### 4.3 Teto das faltas

As faltas vão de 0 a 75, com percentis 90, 95, 97,5 e 99 iguais a 12, 16, 20 e 26. No Acadly, as faltas por disciplina no semestre ficam tipicamente entre 0 e 12. Limitamos (winsorização) as faltas ao percentil 95 do conjunto de treino, para que poucos alunos com dezenas de faltas não definam a inclinação do modelo. O teto é aprendido dentro de cada dobra da validação cruzada, sem vazamento. A sensibilidade é desprezível: a ROC-AUC média da variante A é 0,705 com teto no percentil 90 e 0,706 nos percentis 95, 97,5, 99 e sem teto. A mesma etapa recorta todas as variáveis no intervalo [mínimo, máximo] observado no treino, e o app aplica exatamente o mesmo recorte.

## 5. Modelagem

Comparamos quatro algoritmos em cada variante, com todas as variáveis candidatas (A: faltas, horas e reprovações; B: as mesmas mais a nota da P1): regressão logística (com padronização das entradas e regularização L2, C = 1), árvore de decisão (profundidade máxima 4, mínimo de 20 registros por folha), *random forest* (300 árvores, mínimo de 10 registros por folha) e *gradient boosting* (150 árvores de profundidade 2, taxa de aprendizado 0,05). Os hiperparâmetros foram fixados antes da comparação, sem busca, para evitar sobreajuste à validação.

A validação usou **StratifiedGroupKFold com 5 dobras**, estratificada pelo alvo e agrupada pela identidade do aluno, de modo que a mesma pessoa nunca aparece no treino e no teste ao mesmo tempo. Reportamos média ± desvio-padrão entre as dobras. Recall, precisão e F1 desta comparação usam como corte a taxa de reprovação do treino de cada dobra (cerca de 0,485), igual para todos os algoritmos.

**Tabela 1 — Variante A, variáveis candidatas (faltas, horas de estudo, reprovações anteriores)**

| Algoritmo | ROC-AUC | PR-AUC | Recall | Precisão | F1 | Brier |
|---|---|---|---|---|---|---|
| Regressão logística | **0,706 ± 0,045** | **0,714 ± 0,035** | 0,476 ± 0,028 | 0,691 ± 0,052 | 0,564 ± 0,034 | **0,216 ± 0,009** |
| Árvore de decisão | 0,694 ± 0,032 | 0,665 ± 0,023 | 0,636 ± 0,065 | 0,628 ± 0,009 | 0,631 ± 0,035 | 0,219 ± 0,008 |
| Random forest | 0,698 ± 0,027 | 0,691 ± 0,019 | 0,591 ± 0,068 | 0,652 ± 0,023 | 0,618 ± 0,038 | 0,218 ± 0,007 |
| Gradient boosting | 0,694 ± 0,038 | 0,693 ± 0,024 | 0,582 ± 0,040 | 0,652 ± 0,040 | 0,615 ± 0,032 | 0,219 ± 0,009 |

**Tabela 2 — Variante B, variáveis candidatas (variante A + nota da P1)**

| Algoritmo | ROC-AUC | PR-AUC | Recall | Precisão | F1 | Brier |
|---|---|---|---|---|---|---|
| Regressão logística | **0,944 ± 0,011** | **0,940 ± 0,014** | 0,871 ± 0,055 | 0,845 ± 0,019 | 0,857 ± 0,029 | **0,095 ± 0,010** |
| Árvore de decisão | 0,938 ± 0,013 | 0,918 ± 0,015 | 0,902 ± 0,033 | 0,833 ± 0,011 | 0,866 ± 0,014 | 0,097 ± 0,012 |
| Random forest | 0,940 ± 0,014 | 0,936 ± 0,013 | 0,902 ± 0,038 | 0,827 ± 0,017 | 0,863 ± 0,022 | 0,098 ± 0,012 |
| Gradient boosting | 0,942 ± 0,014 | 0,937 ± 0,016 | 0,909 ± 0,036 | 0,828 ± 0,009 | 0,866 ± 0,017 | 0,096 ± 0,012 |

As diferenças de recall, precisão e F1 nessas tabelas refletem sobretudo onde cada algoritmo coloca suas probabilidades em relação ao corte fixo; as métricas que não dependem de corte (ROC-AUC, PR-AUC e Brier) favorecem a regressão logística. As curvas ROC e precisão-recall com as previsões fora da dobra estão nas figuras 4 e 5.

![Figura 4 — Curvas ROC e precisão-recall, variante A](figuras/04_curvas_roc_pr_variante_A.png)

![Figura 5 — Curvas ROC e precisão-recall, variante B](figuras/05_curvas_roc_pr_variante_B.png)

## 6. Avaliação

### 6.1 Algoritmo escolhido

A regra, definida antes da comparação, era implantar a regressão logística se a ROC-AUC dela ficasse a no máximo 0,02 (ou um desvio-padrão) da melhor. A regressão logística teve a **maior** ROC-AUC, a maior PR-AUC e o menor escore de Brier nas duas variantes, então foi escolhida sem perda de desempenho. Com três ou quatro variáveis numéricas, os modelos de árvore não encontram interações que compensem sua maior variância. Além disso, a regressão logística é interpretável e pode ser reproduzida exatamente em TypeScript, sem dependências.

### 6.2 Seleção de variáveis

Uma variável sem efeito real acrescenta ruído e mostra ao aluno um "fator" enganoso. Aplicamos à regressão logística de cada variante a seguinte regra, uma variável por vez:

1. intervalo de confiança de 95 % de cada coeficiente por *bootstrap* agrupado por aluno (sorteio de alunos, não de linhas, com reposição; 500 reamostragens);
2. são candidatas à remoção as variáveis cujo intervalo inclui zero; `faltas` fica sempre nas duas variantes e `notaP1` sempre na B;
3. a candidata é removida se a queda média de ROC-AUC e de PR-AUC (mesmas 5 dobras, diferença pareada) for menor que max(0,005; erro-padrão da diferença);
4. na variante A, `horasEstudoSemana` só fica se o efeito for protetor (coeficiente negativo) e o intervalo excluir zero;
5. repete-se até não haver candidatas, e o modelo é reajustado.

**Tabela 3 — Seleção de variáveis (coeficientes padronizados, IC 95 % por bootstrap agrupado)**

| Variante | Rodada | Variável | Coeficiente | IC 95 % | Inclui zero? | ROC-AUC com → sem | PR-AUC com → sem | Decisão |
|---|---|---|---|---|---|---|---|---|
| A | 1 | Faltas na disciplina | 0,326 | 0,168 a 0,479 | não | — | — | mantida (obrigatória) |
| A | 1 | Horas de estudo por semana | −0,253 | −0,419 a −0,115 | não | — | — | mantida (protetora, IC exclui zero) |
| A | 1 | Reprovações anteriores | 0,863 | 0,643 a 1,166 | não | — | — | mantida |
| B | 1 | Faltas na disciplina | 0,308 | 0,099 a 0,508 | não | — | — | mantida (obrigatória) |
| B | 1 | Horas de estudo por semana | −0,052 | −0,272 a 0,135 | **sim** | 0,9439 → 0,9441 (Δ +0,0001; EP 0,0004) | 0,9397 → 0,9380 (Δ −0,0017; EP 0,0004) | **removida** |
| B | 1 | Reprovações anteriores | 0,439 | 0,114 a 0,852 | não | — | — | mantida |
| B | 1 | Nota da P1 | −3,341 | −3,777 a −2,958 | não | — | — | mantida (obrigatória) |
| B | 2 | Faltas na disciplina | 0,310 | 0,107 a 0,508 | não | — | — | mantida |
| B | 2 | Reprovações anteriores | 0,444 | 0,115 a 0,852 | não | — | — | mantida |
| B | 2 | Nota da P1 | −3,346 | −3,776 a −2,963 | não | — | — | mantida |

Resultado:

- **Variante A:** faltas, horas de estudo por semana e reprovações anteriores. Com o alvo de 6,0, o efeito das horas de estudo é protetor e sustentado pelos dados (cada hora a mais por semana multiplica as chances de reprovar por 0,92).
- **Variante B:** faltas, reprovações anteriores e nota da P1. Depois de conhecida a nota da P1, as horas de estudo não acrescentam informação (intervalo de −0,27 a 0,14; a remoção muda a ROC-AUC em +0,0001 e a PR-AUC em −0,0017, abaixo da tolerância de 0,005). As reprovações anteriores continuam com efeito distinguível de zero e ficam.

**Tabela 4 — Desempenho do modelo final (regressão logística, variáveis selecionadas; média ± desvio-padrão em 5 dobras)**

| Variante | Variáveis | ROC-AUC | PR-AUC | Brier |
|---|---|---|---|---|
| A | faltas, horas, reprovações | 0,706 ± 0,045 | 0,714 ± 0,035 | 0,216 ± 0,009 |
| B | faltas, reprovações, nota da P1 | 0,944 ± 0,012 | 0,938 ± 0,014 | 0,095 ± 0,011 |

A nota da P1 é de longe a variável mais informativa: ela leva a ROC-AUC de 0,71 para 0,94 e reduz o Brier de 0,216 para 0,095. Para comparação, um modelo que previsse sempre a taxa média teria Brier de 0,250 (0,485 × 0,515).

### 6.3 Coeficientes do modelo final

O modelo final de cada variante foi reajustado com todos os 991 registros. Coeficientes na escala padronizada (log-odds por +1 desvio-padrão), com intervalo de confiança de 95 % por *bootstrap* agrupado por aluno:

| Variante | Variável | Coeficiente | IC 95 % | Razão de chances por desvio-padrão | Razão de chances por unidade |
|---|---|---|---|---|---|
| A | Intercepto | 0,034 | — | — | — |
| A | Faltas na disciplina | 0,326 | 0,168 a 0,479 | 1,39 | 1,07 por falta |
| A | Horas de estudo por semana | −0,253 | −0,419 a −0,115 | 0,78 | 0,92 por hora |
| A | Reprovações anteriores | 0,863 | 0,643 a 1,166 | 2,37 | 4,07 por reprovação |
| B | Intercepto | −0,139 | — | — | — |
| B | Faltas na disciplina | 0,310 | 0,107 a 0,508 | 1,36 | 1,07 por falta |
| B | Reprovações anteriores | 0,444 | 0,115 a 0,852 | 1,56 | 2,06 por reprovação |
| B | Nota da P1 | −3,346 | −3,776 a −2,963 | 0,035 | 0,10 por ponto |

Médias e desvios usados na padronização: faltas 4,297 ± 4,643; horas 3,889 ± 2,922; reprovações 0,231 ± 0,614; nota da P1 5,709 ± 1,447. Todos os intervalos do modelo final excluem zero (figura 9).

![Figura 9 — Razões de chances com IC 95 %](figuras/09_razao_chances.png)

### 6.4 Limiares e níveis de risco

O app mostra três níveis: **alto** se p ≥ `limiar_alto`, **médio** se p ≥ `limiar_medio`, **baixo** caso contrário. Os limiares foram definidos sobre as previsões fora da dobra do modelo final:

- `limiar_medio`: maior limiar com recall ≥ 0,90;
- `limiar_alto`: maior limiar com recall ≥ 0,75, com piso na taxa de reprovação da base (0,485);
- ambos arredondados para baixo na 3.ª casa decimal.

Na variante A o piso foi aplicado: o limiar com recall 0,75 seria 0,397, e 61,3 % dos alunos receberiam "alto" com risco abaixo da média da base. Com o piso, "alto" sempre significa risco acima da média, e a meta de recall fica com o nível "médio". Na variante B o limiar de recall 0,75 (0,733) já está acima do piso.

**Tabela 5 — Limiares e desempenho (previsões fora da dobra)**

| Variante | Limiar | Valor | Recall | Precisão | F1 | Fração de alunos sinalizada |
|---|---|---|---|---|---|---|
| A | médio | 0,356 | 0,904 | 0,522 | 0,662 | 84,2 % |
| A | alto | 0,485 | 0,484 | 0,681 | 0,566 | 34,5 % |
| B | médio | 0,456 | 0,913 | 0,828 | 0,868 | 53,5 % |
| B | alto | 0,733 | 0,755 | 0,905 | 0,823 | 40,5 % |

Por dobra, no `limiar_alto`, o recall é 0,484 ± 0,041 (A) e 0,755 ± 0,066 (B); a precisão é 0,681 ± 0,038 (A) e 0,905 ± 0,012 (B); o F1 é 0,566 ± 0,037 (A) e 0,822 ± 0,041 (B). No `limiar_medio`, o recall por dobra é 0,904 ± 0,038 (A) e 0,913 ± 0,034 (B). Como os limiares foram escolhidos nas mesmas previsões em que são medidos, esses valores são levemente otimistas. A figura 6 mostra recall e precisão em função do limiar.

**Tabela 6 — Distribuição dos níveis e taxa real de reprovação em cada nível (previsões fora da dobra)**

| Variante | Nível | Fração dos alunos | Taxa real de reprovação |
|---|---|---|---|
| A | baixo | 15,8 % | 29,3 % |
| A | médio | 49,6 % | 41,1 % |
| A | alto | 34,5 % | 68,1 % |
| B | baixo | 46,5 % | 9,1 % |
| B | médio | 13,0 % | 58,9 % |
| B | alto | 40,5 % | 90,5 % |

![Figura 6 — Recall e precisão por limiar](figuras/06_limiares_recall_precisao.png)

![Figura 8 — Matrizes de confusão no limiar alto](figuras/08_matriz_confusao.png)

### 6.5 Calibração

As probabilidades fora da dobra acompanham as taxas observadas nas duas variantes (figura 7). O escore de Brier é 0,216 ± 0,009 (A) e 0,095 ± 0,011 (B), contra 0,250 do modelo que prevê sempre a taxa média. Por isso o app pode mostrar o percentual ao aluno sem recalibração.

![Figura 7 — Curva de calibração](figuras/07_calibracao.png)

### 6.6 Verificação de viés

Sexo e idade não são entradas, mas podem influenciar o resultado por meio das variáveis usadas. No `limiar_alto`, com previsões fora da dobra:

| Variante | Grupo | Registros | Taxa de reprovação | Risco médio previsto | Recall | Taxa de falsos positivos |
|---|---|---|---|---|---|---|
| A | Feminino | 561 | 46,3 % | 47,0 % | 0,438 | 17,9 % |
| A | Masculino | 430 | 51,4 % | 50,7 % | 0,538 | 26,3 % |
| A | ≤ 17 anos | 727 | 46,4 % | 46,2 % | 0,407 | 18,7 % |
| A | ≥ 18 anos | 264 | 54,5 % | 55,1 % | 0,667 | 30,0 % |
| B | Feminino | 561 | 46,3 % | 47,3 % | 0,746 | 7,6 % |
| B | Masculino | 430 | 51,4 % | 50,2 % | 0,765 | 7,2 % |
| B | ≤ 17 anos | 727 | 46,4 % | 46,0 % | 0,727 | 6,7 % |
| B | ≥ 18 anos | 264 | 54,5 % | 55,5 % | 0,819 | 10,0 % |

O risco médio previsto acompanha a taxa real em todos os grupos (diferença máxima de 1,2 ponto percentual), ou seja, não há subestimação sistemática de nenhum grupo. Na variante B, as taxas de falsos positivos são praticamente iguais por sexo e próximas por idade, e as diferenças de recall (0,73 a 0,82) são compatíveis com o ruído de grupos com 144 a 337 reprovados. Na variante A, alunos com 18 anos ou mais e do sexo masculino são sinalizados com mais frequência, tanto corretamente quanto em falsos positivos, porque no secundário português eles têm mais reprovações anteriores e mais faltas. A variante A deve ser tratada como alerta inicial, e essas taxas precisam ser reavaliadas com dados reais do Acadly (figura 10).

![Figura 10 — Recall e falsos positivos por sexo e idade](figuras/10_vies_sexo_idade.png)

## 7. Implantação no Acadly

O notebook exporta os parâmetros para `src/shared/modeloRisco.ts`, um módulo TypeScript sem dependências que roda no navegador e no servidor. O objeto `MODELO` traz a descrição do alvo (`MODELO.alvo`: "Reprovação = nota final abaixo de 6,0 (G3 < 12 na escala 0-20)"), a lista de variáveis de cada variante e os parâmetros. A função `preverRisco` usa a variante B quando há nota da P1 e a A nos demais casos; usa apenas as variáveis da variante escolhida; recorta cada entrada no intervalo do treino; padroniza; calcula z = intercepto + Σ coeficiente × valor padronizado e p = 1 / (1 + e^(−z)). Ela devolve a probabilidade, o nível e os **fatores**: a contribuição de cada variável usada, em log-odds em relação ao aluno médio da base, ordenadas pela importância, que o app mostra como explicação ("suas faltas aumentam o risco", "sua nota da P1 reduz o risco"). Depois da P1, as horas de estudo deixam de aparecer como fator, porque a variante B não as usa.

Um teste automatizado (`tests/paridade.test.ts`) compara a implementação TypeScript com o `predict_proba` do scikit-learn em 364 casos (dentro e fora das faixas válidas, casos de borda e as duas variantes). A maior diferença é da ordem de 1e-16, abaixo da tolerância de 1e-9, e o nível coincide em todos os casos.

Exemplos (saída de `preverRisco`):

| Entrada | Variante | Probabilidade | Nível |
|---|---|---|---|
| 6 faltas, 3,2 h/semana, 1 reprovação, P1 = 5,2 | B | 84,7 % | alto |
| 4 faltas, 1,8 h/semana, 1 reprovação, P1 = 7,6 | B | 1,8 % | baixo |
| 2 faltas, 2,5 h/semana, 1 reprovação, P1 = 8,0 | B | 0,7 % | baixo |
| 3 faltas, 1,4 h/semana, 1 reprovação, P1 = 7,1 | B | 5,3 % | baixo |
| 4 faltas, 2 h/semana, 0 reprovações, sem P1 | A | 46,3 % | médio |
| 10 faltas, 1 h/semana, 2 reprovações, P1 = 3,0 | B | 99,96 % | alto |

**De onde vêm as entradas.** A view `vw_variaveis_modelo` monta uma linha por matrícula em curso de quem usa o Acadly: soma as faltas lançadas pela faculdade (`inst.falta`), conta as reprovações em períodos anteriores (`inst.matricula`), pega a nota da primeira prova da turma (`inst.nota`) e calcula a média semanal de horas de estudo a partir de `sessao_estudo`. A view respeita a segurança por linha de quem consulta, então cada estudante só calcula o próprio risco. Quando a faculdade lança uma falta ou uma nota (ou o estudante registra horas), a próxima abertura do Dashboard recalcula o risco; a API grava uma nova linha em `predicao_risco` (com o usuário, a matrícula e a versão do modelo) só quando as entradas mudaram, e avisa o estudante quando o nível passa a alto. O teste CT007 (`tests/api.test.ts`) confere esse caminho.

**Estado do modelo nesta versão.** O modelo já foi definido, treinado e avaliado nas etapas anteriores; nesta versão ele foi **validado e documentado**: paridade entre o TypeScript e o scikit-learn, métricas por grupo e explicação em linguagem simples na tela, sempre como estimativa e não como certeza. O treino e todas as métricas usam somente os dados reais e públicos do UCI. A base fictícia da faculdade serve apenas para a demonstração e não entrou no treino nem nas métricas.

**Quem vê o quê.** O aluno vê apenas o próprio risco, por disciplina, com os fatores. O professor vê somente agregados da turma (por exemplo, quantos alunos estão em cada nível) e apenas para turmas com 5 alunos ou mais, para que não seja possível identificar um aluno pelo agregado. O objeto `MODELO` (parâmetros, versão e métricas) é gravado junto das previsões, o que permite saber qual versão do modelo gerou cada resultado.

## 8. Limitações

- **Mudança de domínio.** Os dados são de alunos do ensino secundário de duas escolas portuguesas (15 a 22 anos), não de estudantes de ensino superior no Brasil. Os coeficientes indicam direções plausíveis, mas os valores das probabilidades não foram validados no público do Acadly.
- **Critério de aprovação transposto.** Os alunos portugueses foram avaliados pelo critério de 10 em 20; o modelo usa 12 em 20 (6,0) para acompanhar o Acadly. Ou seja, o modelo aprende quem ficaria abaixo de 6,0, não quem de fato foi reprovado na escola de origem; alunos com G3 entre 10 e 11 foram aprovados em Portugal, mas contam como reprovação aqui. Instituições com média 7,0 exigem mudar `NOTA_CORTE_20` e retreinar.
- **Base quase equilibrada.** Com o corte de 6,0, 48,5 % dos registros são reprovações. Num curso superior real a taxa tende a ser menor, e as probabilidades absolutas tendem a superestimar o risco até que o modelo seja recalibrado com dados locais.
- **Mapeamento das variáveis.** O UCI mede o tempo de estudo semanal geral, em faixas declaradas; o Acadly mede horas registradas por disciplina. As faltas do UCI se referem ao ano letivo, as do Acadly ao semestre. A nota G1 é a nota do primeiro período, não de uma prova isolada.
- **Seleção feita nos mesmos dados.** A seleção de variáveis usou a mesma base da avaliação; com apenas uma variável removida e diferença desprezível, o otimismo resultante é pequeno, mas existe.
- **Abandono não modelado.** A exclusão dos registros com G3 = 0 deixa de fora alunos que não fizeram a avaliação final.
- **Poder limitado da variante A.** Sem nota, a ROC-AUC é 0,71 e metade dos alunos fica em "médio" no início do semestre.
- **Dados de demonstração.** Os alunos, as notas e as faltas exibidos na versão de demonstração do Acadly vêm de um banco institucional fictício que representa o sistema da faculdade; nenhuma métrica deste capítulo foi calculada com esses dados.
- **Tamanho da base.** São 991 registros e 481 reprovações; os desvios-padrão entre dobras (até 0,045 de ROC-AUC na variante A) mostram a incerteza.

Trabalho futuro: recalibrar e revalidar o modelo com dados reais (com consentimento) do Acadly, usando o critério de aprovação da instituição, e monitorar as métricas por grupo a cada versão.

## 9. Ética e LGPD

- **Minimização (art. 6.º, III):** o modelo usa no máximo três variáveis acadêmicas por variante, já necessárias para as funções do app. Sexo e idade não são usados como entrada.
- **Finalidade e transparência (art. 6.º, I e VI):** o risco é apresentado ao próprio aluno como apoio ao estudo, com os fatores que o explicam; o modelo, as métricas e as limitações são públicos neste documento.
- **Não discriminação (art. 6.º, IX):** a verificação de viés por sexo e idade faz parte do processo de treino e deve ser repetida a cada nova versão.
- **Revisão de decisões automatizadas (art. 20):** o resultado não gera nenhuma decisão automática sobre o aluno (nota, matrícula, bolsa); é apenas um aviso. O professor não tem acesso ao risco individual.
- **Dados de terceiros:** o conjunto do UCI é público e anonimizado, distribuído sob licença CC BY 4.0, e é citado conforme exigido.

## Referências

BRASIL. **Lei n.º 13.709, de 14 de agosto de 2018**. Lei Geral de Proteção de Dados Pessoais (LGPD). Brasília, DF: Presidência da República, 2018.

CHAPMAN, Pete et al. **CRISP-DM 1.0**: step-by-step data mining guide. [S. l.]: SPSS, 2000.

CORTEZ, Paulo. **Student Performance**. [Conjunto de dados]. UCI Machine Learning Repository, 2008. DOI: https://doi.org/10.24432/C5TG7T. Disponível em: https://archive.ics.uci.edu/dataset/320/student+performance. Acesso em: 16 dez. 2026.

CORTEZ, Paulo; SILVA, Alice Maria Gonçalves. Using data mining to predict secondary school student performance. *In*: FUTURE BUSINESS TECHNOLOGY CONFERENCE (FUBUTEC 2008), 5., 2008, Porto. **Proceedings** [...]. Porto: EUROSIS, 2008. p. 5-12.

PEDREGOSA, Fabian et al. Scikit-learn: machine learning in Python. **Journal of Machine Learning Research**, v. 12, p. 2825-2830, 2011.

**Notas para conferência antes da entrega:**

- O DOI 10.24432/C5TG7T foi confirmado na API do UCI. A licença CC BY 4.0 é a padrão do UCI, mas não foi possível confirmá-la na página do conjunto (a página é renderizada por JavaScript); confira o campo de licença em https://archive.ics.uci.edu/dataset/320/student+performance.
- As páginas (5-12) e a editora (EUROSIS) do artigo da FUBUTEC 2008 não foram conferidas em fonte primária; confira nos anais ou no repositório da Universidade do Minho.
