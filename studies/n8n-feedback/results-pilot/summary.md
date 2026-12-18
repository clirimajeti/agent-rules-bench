# n8n-feedback

Repo: https://github.com/n8n-io/n8n.git @ c08ba2dd33b2955577971e0e210c77c66ca7bd7e, baseline arm: prose.

| arm | model | runs | ok | total cost | draft | fix | fix sessions | turns | input tokens | output tokens | seconds | runs broken after task | runs broken at end | hook catches | capped | builds | verified |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| prose | haiku | 4 | 4 | $0.157 ±0.220 | $0.147 | $0.009 | 2 | 60.8 | 3222794 | 36142 | 232 | 2 | 0 | 0 | 0 | - | - |
| prose | sonnet | 4 | 4 | $0.687 ±0.404 | $0.485 | $0.202 | 4 | 47.0 | 1547383 | 19240 | 171 | 4 | 1 | 0 | 0 | - | - |
| prose_nolintdoc | haiku | 4 | 4 | $0.101 ±0.117 | $0.090 | $0.011 | 3 | 45.3 | 2393137 | 30211 | 205 | 3 | 1 | 0 | 0 | - | - |
| prose_nolintdoc | sonnet | 4 | 4 | $0.647 ±0.317 | $0.419 | $0.227 | 4 | 47.5 | 1310715 | 17225 | 154 | 4 | 1 | 0 | 0 | - | - |
| rules_hook | haiku | 4 | 4 | $0.158 ±0.207 | $0.153 | $0.005 | 1 | 62.0 | 3358950 | 37771 | 257 | 1 | 1 | 9 | 0 | - | - |
| rules_hook | sonnet | 4 | 4 | $0.449 ±0.401 | $0.449 | $0.000 | 0 | 33.3 | 1025820 | 14522 | 129 | 0 | 0 | 8 | 0 | - | - |
| rules_nohook | haiku | 4 | 4 | $0.153 ±0.138 | $0.144 | $0.009 | 2 | 57.3 | 3239152 | 38468 | 225 | 2 | 0 | 0 | 0 | - | - |
| rules_nohook | sonnet | 4 | 4 | $0.643 ±0.347 | $0.447 | $0.196 | 4 | 43.3 | 1345746 | 16509 | 183 | 4 | 1 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | haiku | 4 | 4 | $0.140 ±0.140 | $0.117 | $0.024 | 4 | 71.0 | 3147976 | 37768 | 228 | 4 | 0 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | sonnet | 4 | 4 | $0.725 ±0.441 | $0.506 | $0.220 | 4 | 52.0 | 1661130 | 19661 | 149 | 4 | 1 | 0 | 0 | - | - |
| rules_pointers | haiku | 4 | 4 | $0.113 ±0.109 | $0.090 | $0.024 | 3 | 67.3 | 3374095 | 39184 | 225 | 3 | 1 | 0 | 0 | - | - |
| rules_pointers | sonnet | 4 | 4 | $0.784 ±0.736 | $0.614 | $0.170 | 2 | 50.5 | 2085076 | 23108 | 192 | 2 | 1 | 0 | 0 | - | - |

## Against the baseline arm

- haiku: prose_nolintdoc vs prose: total cost -$0.056 (-36%), inside the spread
- haiku: rules_hook vs prose: total cost +$0.002 (1%), inside the spread
- haiku: rules_nohook vs prose: total cost -$0.004 (-2%), inside the spread
- haiku: rules_nohook_nolintdoc vs prose: total cost -$0.016 (-10%), inside the spread
- haiku: rules_pointers vs prose: total cost -$0.043 (-28%), inside the spread
- sonnet: prose_nolintdoc vs prose: total cost -$0.040 (-6%), inside the spread
- sonnet: rules_hook vs prose: total cost -$0.238 (-35%), inside the spread
- sonnet: rules_nohook vs prose: total cost -$0.044 (-6%), inside the spread
- sonnet: rules_nohook_nolintdoc vs prose: total cost +$0.038 (6%), inside the spread
- sonnet: rules_pointers vs prose: total cost +$0.097 (14%), inside the spread
