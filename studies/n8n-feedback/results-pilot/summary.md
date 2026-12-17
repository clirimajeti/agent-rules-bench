# n8n-feedback

Repo: https://github.com/n8n-io/n8n.git @ c08ba2dd33b2955577971e0e210c77c66ca7bd7e, baseline arm: prose.

| arm | model | runs | ok | total cost | draft | fix | fix sessions | turns | input tokens | output tokens | seconds | runs broken after task | runs broken at end | hook catches | capped | builds | verified |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| prose | haiku | 4 | 4 | $0.038 ±0.018 | $0.029 | $0.009 | 2 | 38.8 | 1398818 | 22328 | 107 | 2 | 0 | 0 | 0 | - | - |
| prose | sonnet | 4 | 4 | $0.286 ±0.127 | $0.171 | $0.115 | 3 | 19.0 | 372823 | 6817 | 46 | 3 | 0 | 0 | 0 | - | - |
| prose_lint | haiku | 4 | 4 | $0.024 ±0.005 | $0.024 | $0.000 | 0 | 24.5 | 756117 | 14631 | 77 | 0 | 0 | 3 | 0 | - | - |
| prose_lint | sonnet | 4 | 4 | $0.181 ±0.027 | $0.181 | $0.000 | 0 | 12.5 | 241846 | 4514 | 34 | 0 | 0 | 4 | 0 | - | - |
| prose_review | haiku | 4 | 4 | $0.048 ±0.022 | $0.040 | $0.007 | 1 | 41.5 | 1703820 | 24445 | 133 | 1 | 1 | 0 | 0 | - | - |
| prose_review | sonnet | 4 | 4 | $0.247 ±0.053 | $0.247 | $0.000 | 0 | 18.5 | 433560 | 6557 | 47 | 0 | 0 | 0 | 0 | - | - |
| rules | haiku | 4 | 4 | $0.026 ±0.013 | $0.026 | $0.000 | 0 | 25.0 | 881964 | 14169 | 73 | 0 | 0 | 3 | 0 | - | - |
| rules | sonnet | 4 | 4 | $0.186 ±0.020 | $0.186 | $0.000 | 0 | 13.5 | 261520 | 5022 | 37 | 0 | 0 | 4 | 0 | - | - |
| rules_nohook | haiku | 4 | 4 | $0.039 ±0.017 | $0.028 | $0.011 | 3 | 38.5 | 1382713 | 21652 | 106 | 3 | 0 | 0 | 0 | - | - |
| rules_nohook | sonnet | 4 | 4 | $0.280 ±0.117 | $0.168 | $0.112 | 3 | 19.0 | 385791 | 6510 | 53 | 3 | 0 | 0 | 0 | - | - |

## Against the baseline arm

- haiku: prose_lint vs prose: total cost -$0.014 (-37%), inside the spread
- haiku: prose_review vs prose: total cost +$0.009 (24%), inside the spread
- haiku: rules vs prose: total cost -$0.013 (-33%), inside the spread
- haiku: rules_nohook vs prose: total cost +$0.000 (1%), inside the spread
- sonnet: prose_lint vs prose: total cost -$0.105 (-37%), inside the spread
- sonnet: prose_review vs prose: total cost -$0.039 (-14%), inside the spread
- sonnet: rules vs prose: total cost -$0.100 (-35%), inside the spread
- sonnet: rules_nohook vs prose: total cost -$0.006 (-2%), inside the spread
