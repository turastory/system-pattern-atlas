# Postmortem: 60% of order requests failed after a config push

Date: 2026-12-07  
Owner: orders-sre  
Status: draft, for review

## Summary

A config push turned on pricing_v2 on both instances; about 60% of order requests failed with 500 for 93 s until the push was rolled back.

## Impact

- Requests: 17000, failed: 5516 (32.4%)
- Failures from 00:30 to 02:03 (93 s)

## Timeline

| Time  | Source     | Event                                                                                                  |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------ |
| 00:30 | operator   | config push {"pricing_v2": true} to 2 of 2 instances: gd-app1 pricing_v2=true; gd-app2 pricing_v2=true |
| 00:30 | nginx      | first 500 in the access log                                                                            |
| 00:33 | prometheus | ErrorRatioHigh pending                                                                                 |
| 01:33 | prometheus | ErrorRatioHigh firing                                                                                  |
| 02:03 | nginx      | last 500 in the access log                                                                             |
| 02:03 | on-call    | config rollback {"pricing_v2": false} on gd-app1 pricing_v2=false; gd-app2 pricing_v2=false            |

## Root cause and trigger

The pricing_v2 code path fails 60% of order requests. The config push that turned it on reached both instances in the same second, so every user saw the failures until the rollback.

## Contributing factors

- F1: The push tool applied the config to 2 of 2 instances at once; nothing compared one instance against the others first.
- F2: No test exercised the pricing_v2 path before a config could turn it on.
- F3: ErrorRatioHigh waits for 1 minute over 5%; it fired 63 s after the first failed request.
- F4: The rollback was a manual request to each instance; the runbook had no command for it.

## Action items

| Action item                                                                                        | Type     | Priority | Owner          | Bug     | Factor |
| -------------------------------------------------------------------------------------------------- | -------- | -------- | -------------- | ------- | ------ |
| Add an integration test for the pricing_v2 path and require it before a config can enable the flag | prevent  | P0       | pricing-team   | LAB-101 | F2     |
| Push config to one instance first and stop the push when its 5xx share is above 1% after 1 minute  | mitigate | P1       | config-tooling | LAB-102 | F1     |
| Add a fast page: 5xx share above 20% for 10 s                                                      | detect   | P1       | orders-sre     | LAB-103 | F3     |
| Add a one-command config rollback for all instances to the runbook                                 | mitigate | P2       | orders-sre     | LAB-104 | F4     |
