-- Incident time metrics in PostgreSQL: mean, median and 90th percentile in minutes for every
-- definition of incidentMetrics.ts, then the time to recovery by calendar quarter.
-- percentile_cont interpolates between the closest ranks, as percentile() there does.
-- The recorded mttr runs ran this file with psql on postgres:17 over the generated log and
-- compared every number with the TypeScript results.

CREATE TABLE IF NOT EXISTS incidents (
  id              text PRIMARY KEY,
  cause           text NOT NULL CHECK (cause IN ('deploy', 'other')),
  started_at      timestamptz NOT NULL,
  detected_at     timestamptz NOT NULL,
  acknowledged_at timestamptz NOT NULL,
  mitigated_at    timestamptz NOT NULL,
  recovered_at    timestamptz NOT NULL,
  resolved_at     timestamptz NOT NULL
);

-- Which two timestamps each definition spans.
WITH spans AS (
  SELECT 'ttd' AS definition, cause, started_at AS from_at, detected_at AS to_at FROM incidents
  UNION ALL SELECT 'tta', cause, detected_at, acknowledged_at FROM incidents
  UNION ALL SELECT 'ttm', cause, started_at, mitigated_at FROM incidents
  UNION ALL SELECT 'recovery', cause, started_at, recovered_at FROM incidents
  UNION ALL SELECT 'repair', cause, acknowledged_at, recovered_at FROM incidents
  UNION ALL SELECT 'respond', cause, detected_at, recovered_at FROM incidents
  UNION ALL SELECT 'resolve', cause, started_at, resolved_at FROM incidents
  -- DORA's failed deployment recovery time: recovery, for incidents a deployment caused.
  UNION ALL SELECT 'failed_deployment_recovery', cause, started_at, recovered_at
    FROM incidents WHERE cause = 'deploy'
),
minutes AS (
  SELECT definition, extract(epoch FROM to_at - from_at) / 60 AS m FROM spans
)
SELECT definition,
       count(*) AS n,
       round(avg(m)::numeric, 3) AS mean,
       round((percentile_cont(0.5) WITHIN GROUP (ORDER BY m))::numeric, 3) AS median,
       round((percentile_cont(0.9) WITHIN GROUP (ORDER BY m))::numeric, 3) AS p90
FROM minutes
GROUP BY definition
ORDER BY definition;

-- Time to recovery by quarter: the mean moves with one long incident, the median much less.
SELECT to_char(date_trunc('quarter', started_at AT TIME ZONE 'UTC'), 'YYYY-"Q"Q') AS quarter,
       count(*) AS n,
       round(avg(extract(epoch FROM recovered_at - started_at) / 60)::numeric, 3) AS mean,
       round((percentile_cont(0.5) WITHIN GROUP (
         ORDER BY extract(epoch FROM recovered_at - started_at) / 60))::numeric, 3) AS median
FROM incidents
GROUP BY 1
ORDER BY 1;
