-- ShadowBase Metadata Schema (PostgreSQL 16+)
-- Stores registered database profiles, ephemeral sandbox runs, migrations, replay telemetry, and evaluations.

CREATE TABLE IF NOT EXISTS db_connections (
    id              UUID PRIMARY KEY,
    name            VARCHAR(120) NOT NULL UNIQUE,
    environment     VARCHAR(32) NOT NULL,
    host            VARCHAR(255) NOT NULL,
    port            INTEGER NOT NULL DEFAULT 5432,
    database_name   VARCHAR(120) NOT NULL,
    schema_name     VARCHAR(120) NOT NULL DEFAULT 'public',
    username        VARCHAR(120) NOT NULL,
    encrypted_secret TEXT,
    ssl_mode        VARCHAR(32) NOT NULL DEFAULT 'prefer',
    read_only_guard BOOLEAN NOT NULL DEFAULT TRUE,
    last_status     VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
    last_checked_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sandbox_instances (
    id                  UUID PRIMARY KEY,
    source_connection_id UUID REFERENCES db_connections(id) ON DELETE SET NULL,
    container_id        VARCHAR(128),
    docker_image        VARCHAR(128) NOT NULL DEFAULT 'postgres:16-alpine',
    sandbox_name        VARCHAR(120) NOT NULL,
    jdbc_url            VARCHAR(512),
    mapped_port         INTEGER,
    status              VARCHAR(32) NOT NULL,
    wal_level           VARCHAR(32) NOT NULL DEFAULT 'logical',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    destroyed_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS migration_runs (
    id                  UUID PRIMARY KEY,
    sandbox_id          UUID NOT NULL REFERENCES sandbox_instances(id) ON DELETE CASCADE,
    title               VARCHAR(200) NOT NULL,
    sql_script          TEXT NOT NULL,
    checksum_sha256     VARCHAR(64) NOT NULL,
    status              VARCHAR(32) NOT NULL,
    execution_time_ms   BIGINT,
    statements_executed INTEGER NOT NULL DEFAULT 0,
    error_message       TEXT,
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS cdc_streams (
    id                  UUID PRIMARY KEY,
    sandbox_id          UUID NOT NULL REFERENCES sandbox_instances(id) ON DELETE CASCADE,
    connector_name      VARCHAR(120) NOT NULL,
    kafka_topic_prefix  VARCHAR(120) NOT NULL,
    slot_name           VARCHAR(120) NOT NULL,
    status              VARCHAR(32) NOT NULL,
    events_captured     BIGINT NOT NULL DEFAULT 0,
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    stopped_at          TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS replay_sessions (
    id                  UUID PRIMARY KEY,
    sandbox_id          UUID NOT NULL REFERENCES sandbox_instances(id) ON DELETE CASCADE,
    migration_run_id    UUID REFERENCES migration_runs(id) ON DELETE SET NULL,
    total_queries       INTEGER NOT NULL DEFAULT 0,
    succeeded_queries   INTEGER NOT NULL DEFAULT 0,
    failed_queries      INTEGER NOT NULL DEFAULT 0,
    p95_latency_ms      DOUBLE PRECISION,
    status              VARCHAR(32) NOT NULL,
    started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at        TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sql_error_events (
    id                  UUID PRIMARY KEY,
    replay_session_id   UUID REFERENCES replay_sessions(id) ON DELETE CASCADE,
    migration_run_id    UUID REFERENCES migration_runs(id) ON DELETE CASCADE,
    sql_state           VARCHAR(16),
    error_code          VARCHAR(32),
    severity            VARCHAR(24) NOT NULL,
    statement_preview   TEXT NOT NULL,
    error_detail        TEXT NOT NULL,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS migration_reports (
    id                  UUID PRIMARY KEY,
    migration_run_id    UUID NOT NULL REFERENCES migration_runs(id) ON DELETE CASCADE,
    replay_session_id   UUID REFERENCES replay_sessions(id) ON DELETE SET NULL,
    risk_score          INTEGER NOT NULL,
    verdict             VARCHAR(32) NOT NULL,
    lock_risk_summary   TEXT,
    breaking_changes    TEXT,
    recommendations     TEXT,
    generated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
