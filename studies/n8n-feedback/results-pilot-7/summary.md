# n8n-feedback

Repo: https://github.com/n8n-io/n8n.git @ c08ba2dd33b2955577971e0e210c77c66ca7bd7e, baseline arm: prose.

| arm | model | runs | ok | total cost | draft | fix | fix sessions | turns | input tokens | output tokens | seconds | runs broken after task | runs broken at end | hook catches | capped | builds | verified |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| prose | haiku | 4 | 4 | $0.142 ±0.170 | $0.127 | $0.015 | 3 | 65.3 | 3423160 | 42922 | 227 | 3 | 0 | 0 | 0 | - | - |
| prose | sonnet | 4 | 4 | $0.684 ±0.393 | $0.480 | $0.204 | 4 | 49.3 | 1525627 | 18199 | 160 | 4 | 0 | 0 | 0 | - | - |
| prose_nolintdoc | haiku | 4 | 4 | $0.166 ±0.218 | $0.155 | $0.011 | 2 | 57.3 | 3183735 | 37507 | 214 | 2 | 0 | 0 | 0 | - | - |
| prose_nolintdoc | sonnet | 4 | 4 | $0.787 ±0.525 | $0.556 | $0.231 | 4 | 54.3 | 1883585 | 21681 | 196 | 4 | 0 | 0 | 0 | - | - |
| rules_hook | haiku | 4 | 4 | $0.221 ±0.253 | $0.221 | $0.000 | 0 | 52.0 | 3999022 | 37822 | 245 | 0 | 0 | 9 | 1 | - | - |
| rules_hook | sonnet | 4 | 4 | $0.500 ±0.469 | $0.453 | $0.047 | 1 | 38.5 | 1150296 | 14723 | 168 | 1 | 0 | 9 | 0 | - | - |
| rules_nohook | haiku | 4 | 4 | $0.103 ±0.126 | $0.099 | $0.004 | 1 | 49.8 | 2712050 | 31314 | 224 | 1 | 1 | 0 | 0 | - | - |
| rules_nohook | sonnet | 4 | 4 | $0.631 ±0.386 | $0.399 | $0.232 | 4 | 44.3 | 1273086 | 17509 | 184 | 4 | 1 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | haiku | 4 | 4 | $0.136 ±0.129 | $0.112 | $0.023 | 4 | 72.5 | 3501178 | 42484 | 266 | 4 | 0 | 0 | 0 | - | - |
| rules_nohook_nolintdoc | sonnet | 4 | 4 | $0.750 ±0.511 | $0.525 | $0.225 | 4 | 48.0 | 1771179 | 18955 | 143 | 4 | 1 | 0 | 0 | - | - |

## Against the baseline arm

- haiku: prose_nolintdoc vs prose: total cost +$0.024 (17%), inside the spread
- haiku: rules_hook vs prose: total cost +$0.079 (56%), inside the spread
- haiku: rules_nohook vs prose: total cost -$0.039 (-27%), inside the spread
- haiku: rules_nohook_nolintdoc vs prose: total cost -$0.007 (-5%), inside the spread
- sonnet: prose_nolintdoc vs prose: total cost +$0.103 (15%), inside the spread
- sonnet: rules_hook vs prose: total cost -$0.184 (-27%), inside the spread
- sonnet: rules_nohook vs prose: total cost -$0.053 (-8%), inside the spread
- sonnet: rules_nohook_nolintdoc vs prose: total cost +$0.066 (10%), inside the spread
