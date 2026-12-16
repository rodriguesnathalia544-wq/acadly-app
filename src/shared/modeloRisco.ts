// Gerado por ml/modelo_risco.ipynb, não edite à mão.
// Modelo de risco de reprovação por disciplina (regressão logística treinada com o
// conjunto UCI Student Performance). Para regenerar, veja ml/README.md.
// Sem dependências: roda no navegador e no Node.

export type EntradaRisco = { faltas: number; horasEstudoSemana: number; reprovacoesAnteriores: number; notaP1?: number | null };
export type FatorRisco = { variavel: string; rotulo: string; contribuicao: number };
export type ResultadoRisco = { modelo: "A" | "B"; probabilidade: number; nivel: "baixo" | "medio" | "alto"; fatores: FatorRisco[]; versao: string };

type ParametrosVariante = {
  variaveis: string[];
  intercepto: number;
  coeficientes: Record<string, number>;
  media: Record<string, number>;
  desvio: Record<string, number>;
  minimo: Record<string, number>;
  maximo: Record<string, number>;
  limiar_medio: number;
  limiar_alto: number;
};

export const MODELO: {
  nome: string;
  versao: string;
  alvo: string;
  algoritmo: string;
  variaveis: { nome: string; rotulo: string; unidade: string; origem_uci: string; transformacao: string }[];
  variantes: Record<"A" | "B", ParametrosVariante>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metricas: any;
  base_treino: string;
  treinado_em: string;
} = {
  "nome": "risco_reprovacao",
  "versao": "2026.12.2",
  "alvo": "Reprovação = nota final abaixo de 6,0 (G3 < 12 na escala 0-20)",
  "algoritmo": "Regressão logística (scikit-learn 1.10.0; L2, C = 1; entradas recortadas e padronizadas)",
  "variaveis": [
    {
      "nome": "faltas",
      "rotulo": "Faltas na disciplina",
      "unidade": "aulas",
      "origem_uci": "absences",
      "transformacao": "valor bruto; registros com G3 = 0 excluídos do treino; teto no percentil 95 do treino; usada nas variantes A e B"
    },
    {
      "nome": "horasEstudoSemana",
      "rotulo": "Horas de estudo por semana",
      "unidade": "horas por semana",
      "origem_uci": "studytime",
      "transformacao": "1 -> 1; 2 -> 3,5; 3 -> 7,5; 4 -> 12 (ponto médio das faixas); usada nas variantes A"
    },
    {
      "nome": "reprovacoesAnteriores",
      "rotulo": "Reprovações anteriores",
      "unidade": "reprovações",
      "origem_uci": "failures",
      "transformacao": "0 a 3 (3 = três ou mais); usada nas variantes A e B"
    },
    {
      "nome": "notaP1",
      "rotulo": "Nota da P1",
      "unidade": "pontos (0 a 10)",
      "origem_uci": "G1",
      "transformacao": "G1 / 2 (escala de 0 a 20 para 0 a 10); usada nas variantes B"
    }
  ],
  "variantes": {
    "A": {
      "variaveis": [
        "faltas",
        "horasEstudoSemana",
        "reprovacoesAnteriores"
      ],
      "intercepto": 0.03357472579372539,
      "coeficientes": {
        "faltas": 0.3257187191807178,
        "horasEstudoSemana": -0.2528101175345628,
        "reprovacoesAnteriores": 0.8629579612647382
      },
      "media": {
        "faltas": 4.296670030272452,
        "horasEstudoSemana": 3.8890010090817357,
        "reprovacoesAnteriores": 0.23107971745711403
      },
      "desvio": {
        "faltas": 4.642711703167499,
        "horasEstudoSemana": 2.921576732940127,
        "reprovacoesAnteriores": 0.6143940635210681
      },
      "minimo": {
        "faltas": 0.0,
        "horasEstudoSemana": 1.0,
        "reprovacoesAnteriores": 0.0
      },
      "maximo": {
        "faltas": 16.0,
        "horasEstudoSemana": 12.0,
        "reprovacoesAnteriores": 3.0
      },
      "limiar_medio": 0.356,
      "limiar_alto": 0.485
    },
    "B": {
      "variaveis": [
        "faltas",
        "reprovacoesAnteriores",
        "notaP1"
      ],
      "intercepto": -0.13909347707270614,
      "coeficientes": {
        "faltas": 0.3100527003072427,
        "reprovacoesAnteriores": 0.44431233266451275,
        "notaP1": -3.3456577775909526
      },
      "media": {
        "faltas": 4.296670030272452,
        "reprovacoesAnteriores": 0.23107971745711403,
        "notaP1": 5.708879919273461
      },
      "desvio": {
        "faltas": 4.642711703167499,
        "reprovacoesAnteriores": 0.6143940635210681,
        "notaP1": 1.447103602454407
      },
      "minimo": {
        "faltas": 0.0,
        "reprovacoesAnteriores": 0.0,
        "notaP1": 0.0
      },
      "maximo": {
        "faltas": 16.0,
        "reprovacoesAnteriores": 3.0,
        "notaP1": 9.5
      },
      "limiar_medio": 0.456,
      "limiar_alto": 0.733
    }
  },
  "metricas": {
    "A": {
      "variaveis": [
        "faltas",
        "horasEstudoSemana",
        "reprovacoesAnteriores"
      ],
      "n": 991,
      "n_alunos": 647,
      "taxa_reprovacao": 0.4853683148335015,
      "folds": 5,
      "roc_auc": {
        "media": 0.7057450818975608,
        "desvio": 0.04508242698997681
      },
      "pr_auc": {
        "media": 0.7136994760710305,
        "desvio": 0.03528904378896506
      },
      "brier": {
        "media": 0.21645816654131775,
        "desvio": 0.009439636542840874
      },
      "recall": {
        "media": 0.4844931271477663,
        "desvio": 0.04052771596904167
      },
      "precision": {
        "media": 0.6814094153964886,
        "desvio": 0.03764930391504381
      },
      "f1": {
        "media": 0.5658707319270817,
        "desvio": 0.03736102213155058
      },
      "limiar_das_metricas_de_corte": "limiar_alto",
      "no_limiar_medio": {
        "recall": {
          "media": 0.9043599656357388,
          "desvio": 0.03786139530693243
        },
        "precision": {
          "media": 0.5217117946318498,
          "desvio": 0.020685335680479658
        },
        "f1": {
          "media": 0.6616108880342975,
          "desvio": 0.025304166977613868
        }
      },
      "oof": {
        "medio": {
          "limiar": 0.356,
          "recall": 0.9043659043659044,
          "precision": 0.5215827338129496,
          "f1": 0.6615969581749049,
          "fracao_sinalizada": 0.8415741675075681
        },
        "alto": {
          "limiar": 0.485,
          "recall": 0.48440748440748443,
          "precision": 0.6812865497076024,
          "f1": 0.5662211421628189,
          "fracao_sinalizada": 0.34510595358224017
        }
      },
      "limiares": {
        "medio": 0.356,
        "alto": 0.485,
        "criterio": "médio: maior limiar com recall OOF >= 0,90; alto: maior limiar com recall OOF >= 0,75, com piso na taxa de reprovação da base; arredondados para baixo em 3 casas",
        "alto_sem_piso": 0.397,
        "piso_alto": 0.485
      }
    },
    "B": {
      "variaveis": [
        "faltas",
        "reprovacoesAnteriores",
        "notaP1"
      ],
      "n": 991,
      "n_alunos": 647,
      "taxa_reprovacao": 0.4853683148335015,
      "folds": 5,
      "roc_auc": {
        "media": 0.944061530114209,
        "desvio": 0.011558105220421545
      },
      "pr_auc": {
        "media": 0.9380094624593113,
        "desvio": 0.013636069673291788
      },
      "brier": {
        "media": 0.09465840686721531,
        "desvio": 0.01067478814350355
      },
      "recall": {
        "media": 0.7547680412371134,
        "desvio": 0.0664397287739931
      },
      "precision": {
        "media": 0.9052052502105955,
        "desvio": 0.012255338713894757
      },
      "f1": {
        "media": 0.8219504225684211,
        "desvio": 0.04051937496449998
      },
      "limiar_das_metricas_de_corte": "limiar_alto",
      "no_limiar_medio": {
        "recall": {
          "media": 0.9126932989690723,
          "desvio": 0.034191249261550365
        },
        "precision": {
          "media": 0.8283723384640815,
          "desvio": 0.014863743151559817
        },
        "f1": {
          "media": 0.8682479360643999,
          "desvio": 0.01903084226563155
        }
      },
      "oof": {
        "medio": {
          "limiar": 0.456,
          "recall": 0.9126819126819127,
          "precision": 0.8283018867924529,
          "f1": 0.8684470820969338,
          "fracao_sinalizada": 0.5348133198789102
        },
        "alto": {
          "limiar": 0.733,
          "recall": 0.7546777546777547,
          "precision": 0.9052369077306733,
          "f1": 0.8231292517006803,
          "fracao_sinalizada": 0.4046417759838547
        }
      },
      "limiares": {
        "medio": 0.456,
        "alto": 0.733,
        "criterio": "médio: maior limiar com recall OOF >= 0,90; alto: maior limiar com recall OOF >= 0,75, com piso na taxa de reprovação da base; arredondados para baixo em 3 casas",
        "alto_sem_piso": 0.733,
        "piso_alto": 0.485
      }
    },
    "comparacao_algoritmos": {
      "A": [
        {
          "algoritmo": "Regressão logística",
          "roc_auc": {
            "media": 0.7057450818975608,
            "desvio": 0.04508242698997681
          },
          "pr_auc": {
            "media": 0.7136994760710305,
            "desvio": 0.03528904378896506
          },
          "recall": {
            "media": 0.47615979381443296,
            "desvio": 0.028259557272642847
          },
          "precision": {
            "media": 0.6913246143527834,
            "desvio": 0.05172479818161754
          },
          "f1": {
            "media": 0.5635485258312908,
            "desvio": 0.033695037846727977
          },
          "brier": {
            "media": 0.21645816654131775,
            "desvio": 0.009439636542840874
          }
        },
        {
          "algoritmo": "Árvore de decisão",
          "roc_auc": {
            "media": 0.6941567065523018,
            "desvio": 0.03182236614750178
          },
          "pr_auc": {
            "media": 0.665247234515874,
            "desvio": 0.022774317341586883
          },
          "recall": {
            "media": 0.6362328178694158,
            "desvio": 0.06458590817312472
          },
          "precision": {
            "media": 0.6279581301866937,
            "desvio": 0.00920726546996133
          },
          "f1": {
            "media": 0.6309983445060916,
            "desvio": 0.034940014451321964
          },
          "brier": {
            "media": 0.219480624754084,
            "desvio": 0.008056212002072568
          }
        },
        {
          "algoritmo": "Random forest",
          "roc_auc": {
            "media": 0.6983935032728577,
            "desvio": 0.02733590810868039
          },
          "pr_auc": {
            "media": 0.6907634043853272,
            "desvio": 0.019450804724579395
          },
          "recall": {
            "media": 0.5905283505154639,
            "desvio": 0.06774666632787918
          },
          "precision": {
            "media": 0.6518888087964394,
            "desvio": 0.022878707836708322
          },
          "f1": {
            "media": 0.6180008238625103,
            "desvio": 0.03839400336733515
          },
          "brier": {
            "media": 0.21831393564506216,
            "desvio": 0.007412074410874063
          }
        },
        {
          "algoritmo": "Gradient boosting",
          "roc_auc": {
            "media": 0.693693172207653,
            "desvio": 0.03768404545231754
          },
          "pr_auc": {
            "media": 0.6931576048499296,
            "desvio": 0.024032151044038733
          },
          "recall": {
            "media": 0.5821735395189004,
            "desvio": 0.03982748747432177
          },
          "precision": {
            "media": 0.6523803887674546,
            "desvio": 0.039765767666213286
          },
          "f1": {
            "media": 0.6145783836198344,
            "desvio": 0.03183512018620363
          },
          "brier": {
            "media": 0.2190828345453653,
            "desvio": 0.008999421675512738
          }
        }
      ],
      "B": [
        {
          "algoritmo": "Regressão logística",
          "roc_auc": {
            "media": 0.9439122403709901,
            "desvio": 0.01099745616126448
          },
          "pr_auc": {
            "media": 0.9396876356528715,
            "desvio": 0.013781159755055302
          },
          "recall": {
            "media": 0.8711340206185568,
            "desvio": 0.05481255771161135
          },
          "precision": {
            "media": 0.8449359360363976,
            "desvio": 0.018631673043824206
          },
          "f1": {
            "media": 0.857127551860722,
            "desvio": 0.028976575723865482
          },
          "brier": {
            "media": 0.09523597744713036,
            "desvio": 0.010014484819616448
          }
        },
        {
          "algoritmo": "Árvore de decisão",
          "roc_auc": {
            "media": 0.9378964636816765,
            "desvio": 0.013464299542441202
          },
          "pr_auc": {
            "media": 0.9179680578783056,
            "desvio": 0.014833437287485778
          },
          "recall": {
            "media": 0.9023195876288661,
            "desvio": 0.03328748532493917
          },
          "precision": {
            "media": 0.8332177531206657,
            "desvio": 0.010749280148570994
          },
          "f1": {
            "media": 0.8660759118045551,
            "desvio": 0.013974608979563265
          },
          "brier": {
            "media": 0.09722948187760438,
            "desvio": 0.011733900492854409
          }
        },
        {
          "algoritmo": "Random forest",
          "roc_auc": {
            "media": 0.9403507536312545,
            "desvio": 0.014447167943328848
          },
          "pr_auc": {
            "media": 0.935521499625508,
            "desvio": 0.01331428561963983
          },
          "recall": {
            "media": 0.9023410652920962,
            "desvio": 0.037762731476276686
          },
          "precision": {
            "media": 0.8267089747083387,
            "desvio": 0.01697400911880762
          },
          "f1": {
            "media": 0.8626050751416605,
            "desvio": 0.022186354082038902
          },
          "brier": {
            "media": 0.09803004454004718,
            "desvio": 0.01201647024070376
          }
        },
        {
          "algoritmo": "Gradient boosting",
          "roc_auc": {
            "media": 0.9421907221575292,
            "desvio": 0.014052365906526025
          },
          "pr_auc": {
            "media": 0.9365410554165683,
            "desvio": 0.015729922911823655
          },
          "recall": {
            "media": 0.9085695876288659,
            "desvio": 0.036201220978508246
          },
          "precision": {
            "media": 0.8277001950734915,
            "desvio": 0.009296869022771798
          },
          "f1": {
            "media": 0.8659677790604748,
            "desvio": 0.017433388855122016
          },
          "brier": {
            "media": 0.0962971562359789,
            "desvio": 0.012435407016620057
          }
        }
      ]
    },
    "criterio_comparacao": "StratifiedGroupKFold (5 dobras, agrupado por aluno, random_state = 42); média e desvio-padrão amostral entre dobras; recall, precisão e F1 da comparação usam como corte a taxa de reprovação do treino da dobra",
    "alvo": "Reprovação = nota final abaixo de 6,0 (G3 < 12 na escala 0-20)",
    "nota_corte_20": 12,
    "intervalos_coeficientes_bootstrap": {
      "A": {
        "faltas": {
          "coeficiente": 0.3257187191807178,
          "ic95_inferior": 0.16837167664343672,
          "ic95_superior": 0.4785583309521375
        },
        "horasEstudoSemana": {
          "coeficiente": -0.2528101175345628,
          "ic95_inferior": -0.4192424094353736,
          "ic95_superior": -0.11490076531309963
        },
        "reprovacoesAnteriores": {
          "coeficiente": 0.8629579612647382,
          "ic95_inferior": 0.6426492498487142,
          "ic95_superior": 1.1660366298568139
        }
      },
      "B": {
        "faltas": {
          "coeficiente": 0.3100527003072427,
          "ic95_inferior": 0.10703361872797486,
          "ic95_superior": 0.5079656063419379
        },
        "reprovacoesAnteriores": {
          "coeficiente": 0.44431233266451275,
          "ic95_inferior": 0.11482914469121518,
          "ic95_superior": 0.8521930572759405
        },
        "notaP1": {
          "coeficiente": -3.3456577775909526,
          "ic95_inferior": -3.775600185832594,
          "ic95_superior": -2.9625825412124422
        }
      }
    },
    "intervalos_coeficientes_candidatos": {
      "A": {
        "faltas": {
          "coeficiente": 0.3257187191807178,
          "ic95_inferior": 0.16837167664343672,
          "ic95_superior": 0.4785583309521375
        },
        "horasEstudoSemana": {
          "coeficiente": -0.2528101175345628,
          "ic95_inferior": -0.4192424094353736,
          "ic95_superior": -0.11490076531309963
        },
        "reprovacoesAnteriores": {
          "coeficiente": 0.8629579612647382,
          "ic95_inferior": 0.6426492498487142,
          "ic95_superior": 1.1660366298568139
        }
      },
      "B": {
        "faltas": {
          "coeficiente": 0.3080786738631672,
          "ic95_inferior": 0.0994351465360883,
          "ic95_superior": 0.5084271787297335
        },
        "horasEstudoSemana": {
          "coeficiente": -0.05198974875260117,
          "ic95_inferior": -0.271806947296276,
          "ic95_superior": 0.13528695988367062
        },
        "reprovacoesAnteriores": {
          "coeficiente": 0.439363209830237,
          "ic95_inferior": 0.11405184749178725,
          "ic95_superior": 0.8521918670804198
        },
        "notaP1": {
          "coeficiente": -3.3413859417633502,
          "ic95_inferior": -3.776533490032772,
          "ic95_superior": -2.95832337811093
        }
      }
    },
    "variaveis_candidatas": {
      "A": [
        "faltas",
        "horasEstudoSemana",
        "reprovacoesAnteriores"
      ],
      "B": [
        "faltas",
        "horasEstudoSemana",
        "reprovacoesAnteriores",
        "notaP1"
      ]
    },
    "selecao_variaveis": [
      {
        "variante": "A",
        "rodada": 1,
        "variável": "faltas",
        "coeficiente": 0.3257187192,
        "IC 95% inferior": 0.1683716766,
        "IC 95% superior": 0.478558331,
        "IC inclui zero": false,
        "decisão": "mantida (obrigatória)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "A",
        "rodada": 1,
        "variável": "horasEstudoSemana",
        "coeficiente": -0.2528101175,
        "IC 95% inferior": -0.4192424094,
        "IC 95% superior": -0.1149007653,
        "IC inclui zero": false,
        "decisão": "mantida (IC exclui zero)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "A",
        "rodada": 1,
        "variável": "reprovacoesAnteriores",
        "coeficiente": 0.8629579613,
        "IC 95% inferior": 0.6426492498,
        "IC 95% superior": 1.1660366299,
        "IC inclui zero": false,
        "decisão": "mantida (IC exclui zero)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 1,
        "variável": "faltas",
        "coeficiente": 0.3080786739,
        "IC 95% inferior": 0.0994351465,
        "IC 95% superior": 0.5084271787,
        "IC inclui zero": false,
        "decisão": "mantida (obrigatória)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 1,
        "variável": "horasEstudoSemana",
        "coeficiente": -0.0519897488,
        "IC 95% inferior": -0.2718069473,
        "IC 95% superior": 0.1352869599,
        "IC inclui zero": true,
        "decisão": "removida",
        "ROC-AUC com": 0.9439122404,
        "ROC-AUC sem": 0.9440615301,
        "Δ ROC-AUC": 0.0001492897,
        "EP Δ ROC-AUC": 0.0004407405,
        "PR-AUC com": 0.9396876357,
        "PR-AUC sem": 0.9380094625,
        "Δ PR-AUC": -0.0016781732,
        "EP Δ PR-AUC": 0.0004228986
      },
      {
        "variante": "B",
        "rodada": 1,
        "variável": "reprovacoesAnteriores",
        "coeficiente": 0.4393632098,
        "IC 95% inferior": 0.1140518475,
        "IC 95% superior": 0.8521918671,
        "IC inclui zero": false,
        "decisão": "mantida (IC exclui zero)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 1,
        "variável": "notaP1",
        "coeficiente": -3.3413859418,
        "IC 95% inferior": -3.77653349,
        "IC 95% superior": -2.9583233781,
        "IC inclui zero": false,
        "decisão": "mantida (obrigatória)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 2,
        "variável": "faltas",
        "coeficiente": 0.3100527003,
        "IC 95% inferior": 0.1070336187,
        "IC 95% superior": 0.5079656063,
        "IC inclui zero": false,
        "decisão": "mantida (obrigatória)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 2,
        "variável": "reprovacoesAnteriores",
        "coeficiente": 0.4443123327,
        "IC 95% inferior": 0.1148291447,
        "IC 95% superior": 0.8521930573,
        "IC inclui zero": false,
        "decisão": "mantida (IC exclui zero)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      },
      {
        "variante": "B",
        "rodada": 2,
        "variável": "notaP1",
        "coeficiente": -3.3456577776,
        "IC 95% inferior": -3.7756001858,
        "IC 95% superior": -2.9625825412,
        "IC inclui zero": false,
        "decisão": "mantida (obrigatória)",
        "ROC-AUC com": null,
        "ROC-AUC sem": null,
        "Δ ROC-AUC": null,
        "EP Δ ROC-AUC": null,
        "PR-AUC com": null,
        "PR-AUC sem": null,
        "Δ PR-AUC": null,
        "EP Δ PR-AUC": null
      }
    ],
    "criterio_selecao": "remove variável cujo IC 95% bootstrap (agrupado por aluno, 500 reamostragens) inclui zero se a queda média de ROC-AUC e PR-AUC for menor que max(0,005; erro-padrão da diferença pareada); faltas sempre em A e B, notaP1 sempre em B; horasEstudoSemana em A só se protetora com IC excluindo zero",
    "vies": [
      {
        "variante": "A",
        "grupo": "sex = F",
        "registros": 561,
        "reprovados": 260,
        "taxa de reprovação": 0.46345811051693403,
        "risco médio previsto": 0.46959588719597317,
        "recall": 0.43846153846153846,
        "taxa de falsos positivos": 0.17940199335548174
      },
      {
        "variante": "A",
        "grupo": "sex = M",
        "registros": 430,
        "reprovados": 221,
        "taxa de reprovação": 0.513953488372093,
        "risco médio previsto": 0.5069859275382562,
        "recall": 0.5384615384615384,
        "taxa de falsos positivos": 0.2631578947368421
      },
      {
        "variante": "A",
        "grupo": "faixa_etaria = ≤ 17 anos",
        "registros": 727,
        "reprovados": 337,
        "taxa de reprovação": 0.46354883081155435,
        "risco médio previsto": 0.46219019786022686,
        "recall": 0.4065281899109792,
        "taxa de falsos positivos": 0.18717948717948718
      },
      {
        "variante": "A",
        "grupo": "faixa_etaria = ≥ 18 anos",
        "registros": 264,
        "reprovados": 144,
        "taxa de reprovação": 0.5454545454545454,
        "risco médio previsto": 0.5508900292197204,
        "recall": 0.6666666666666666,
        "taxa de falsos positivos": 0.3
      },
      {
        "variante": "B",
        "grupo": "sex = F",
        "registros": 561,
        "reprovados": 260,
        "taxa de reprovação": 0.46345811051693403,
        "risco médio previsto": 0.4725754411123683,
        "recall": 0.7461538461538462,
        "taxa de falsos positivos": 0.07641196013289037
      },
      {
        "variante": "B",
        "grupo": "sex = M",
        "registros": 430,
        "reprovados": 221,
        "taxa de reprovação": 0.513953488372093,
        "risco médio previsto": 0.5024144014236785,
        "recall": 0.7647058823529411,
        "taxa de falsos positivos": 0.07177033492822966
      },
      {
        "variante": "B",
        "grupo": "faixa_etaria = ≤ 17 anos",
        "registros": 727,
        "reprovados": 337,
        "taxa de reprovação": 0.46354883081155435,
        "risco médio previsto": 0.4602033678303363,
        "recall": 0.7270029673590505,
        "taxa de falsos positivos": 0.06666666666666667
      },
      {
        "variante": "B",
        "grupo": "faixa_etaria = ≥ 18 anos",
        "registros": 264,
        "reprovados": 144,
        "taxa de reprovação": 0.5454545454545454,
        "risco médio previsto": 0.5552468434225982,
        "recall": 0.8194444444444444,
        "taxa de falsos positivos": 0.1
      }
    ],
    "escolha": {
      "A": {
        "melhor_auc": "Regressão logística",
        "diferenca_para_logistica": 0.0,
        "comparavel": true
      },
      "B": {
        "melhor_auc": "Regressão logística",
        "diferenca_para_logistica": 0.0,
        "comparavel": true
      }
    },
    "tratamento_dados": {
      "registros_originais": 1044,
      "excluidos_g3_zero": 53,
      "pct_faltas_zero_entre_g3_zero": 1.0,
      "teto_faltas_percentil": 95.0,
      "teto_faltas_modelo_final": 16.0
    }
  },
  "base_treino": "UCI Student Performance (Cortez & Silva, 2008; DOI 10.24432/C5TG7T; CC BY 4.0): 991 registros aluno x disciplina (Matemática e Português) de 647 alunos de duas escolas secundárias de Portugal, após excluir 53 registros com G3 = 0; taxa de reprovação (G3 < 12) = 48.5%; SHA-256 do zip = 82ae9d66437b9808df42e8c89d2bb179c46e9cfbcf06f38abc1d20b3b747e177",
  "treinado_em": "2026-12-16T22:02:39+00:00"
};

const ROTULOS: Record<string, string> = Object.fromEntries(MODELO.variaveis.map((v) => [v.nome, v.rotulo]));

export function preverRisco(e: EntradaRisco): ResultadoRisco {
  // Variante B só quando a nota da P1 é um número finito; senão, variante A.
  const usarB = typeof e.notaP1 === "number" && Number.isFinite(e.notaP1);
  const modelo: "A" | "B" = usarB ? "B" : "A";
  const v = MODELO.variantes[modelo];
  const valores: Record<string, number> = {
    faltas: e.faltas,
    horasEstudoSemana: e.horasEstudoSemana,
    reprovacoesAnteriores: e.reprovacoesAnteriores,
    notaP1: usarB ? (e.notaP1 as number) : Number.NaN,
  };

  let soma = 0;
  const fatores: FatorRisco[] = [];
  for (const nome of v.variaveis) {
    const bruto = valores[nome];
    if (typeof bruto !== "number" || !Number.isFinite(bruto)) {
      throw new RangeError(`preverRisco: "${nome}" precisa ser um número finito`);
    }
    // Mesmo recorte do treino (Limitador) e mesma padronização (StandardScaler).
    const recortado = Math.min(Math.max(bruto, v.minimo[nome]), v.maximo[nome]);
    const padronizado = (recortado - v.media[nome]) / v.desvio[nome];
    const contribuicao = v.coeficientes[nome] * padronizado;
    soma += contribuicao;
    fatores.push({ variavel: nome, rotulo: ROTULOS[nome] ?? nome, contribuicao });
  }
  const z = soma + v.intercepto;
  const probabilidade = 1 / (1 + Math.exp(-z));
  const nivel = probabilidade >= v.limiar_alto ? "alto" : probabilidade >= v.limiar_medio ? "medio" : "baixo";
  fatores.sort((a, b) => Math.abs(b.contribuicao) - Math.abs(a.contribuicao));
  return { modelo, probabilidade, nivel, fatores, versao: MODELO.versao };
}
