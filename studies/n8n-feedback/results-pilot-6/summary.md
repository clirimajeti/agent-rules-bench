# n8n-feedback

Repo: https://github.com/n8n-io/n8n.git @ c08ba2dd33b2955577971e0e210c77c66ca7bd7e, baseline arm: prose.

| arm | model | runs | ok | total cost | draft | fix | fix sessions | turns | input tokens | output tokens | seconds | runs broken after task | runs broken at end | hook catches | capped | builds | verified |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| prose | haiku | 4 | 4 | $0.050 ±0.012 | $0.039 | $0.011 | 2 | 46.5 | 2145495 | 23765 | 178 | 2 | 0 | 0 | 0 | - | - |
| prose | sonnet | 4 | 4 | $0.412 ±0.128 | $0.247 | $0.166 | 3 | 30.3 | 756240 | 8430 | 200 | 3 | 0 | 0 | 0 | - | - |
| prose_nolintdoc | haiku | 4 | 4 | $0.049 ±0.031 | $0.044 | $0.005 | 1 | 37.3 | 1778933 | 18785 | 188 | 1 | 0 | 0 | 0 | - | - |
| prose_nolintdoc | sonnet | 4 | 4 | $0.421 ±0.120 | $0.264 | $0.157 | 3 | 30.5 | 791550 | 8409 | 163 | 3 | 0 | 0 | 0 | - | - |
| rules_hook | haiku | 4 | 4 | $0.039 ±0.009 | $0.039 | $0.000 | 0 | 35.8 | 1755381 | 18389 | 158 | 0 | 0 | 5 | 0 | - | - |
| rules_hook | sonnet | 4 | 4 | $0.281 ±0.057 | $0.281 | $0.000 | 0 | 21.3 | 575210 | 6592 | 107 | 0 | 0 | 4 | 0 | - | - |
| rules_nohook | haiku | 4 | 4 | $0.040 ±0.020 | $0.037 | $0.004 | 1 | 33.8 | 1673849 | 18980 | 151 | 1 | 0 | 0 | 0 | - | - |
| rules_nohook | sonnet | 4 | 4 | $0.448 ±0.148 | $0.275 | $0.173 | 3 | 35.0 | 892722 | 9634 | 188 | 3 | 0 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | haiku | 4 | 4 | $0.088 ±0.081 | $0.038 | $0.050 | 3 | 56.3 | 2610572 | 28160 | 195 | 3 | 0 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | sonnet | 4 | 4 | $0.443 ±0.153 | $0.272 | $0.171 | 3 | 32.3 | 848776 | 9966 | 197 | 3 | 0 | 0 | 0 | - | - |

## Against the baseline arm

- haiku: prose_nolintdoc vs prose: total cost -$0.001 (-2%), inside the spread
- haiku: rules_hook vs prose: total cost -$0.011 (-21%), inside the spread
- haiku: rules_nohook vs prose: total cost -$0.009 (-19%), inside the spread
- haiku: rules_nohook_nolintdoc vs prose: total cost +$0.038 (77%), inside the spread
- sonnet: prose_nolintdoc vs prose: total cost +$0.009 (2%), inside the spread
- sonnet: rules_hook vs prose: total cost -$0.131 (-32%)
- sonnet: rules_nohook vs prose: total cost +$0.035 (9%), inside the spread
- sonnet: rules_nohook_nolintdoc vs prose: total cost +$0.031 (7%), inside the spread
