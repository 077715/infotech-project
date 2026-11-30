package com.shadowbase.system.service;

import com.shadowbase.system.dto.SystemHealthResponse;
import com.shadowbase.system.dto.SystemHealthResponse.DatabaseStatus;
import com.shadowbase.system.dto.SystemHealthResponse.ModuleStatus;
import com.shadowbase.system.dto.SystemHealthResponse.RuntimeInfo;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.time.Instant;
import java.util.List;
import java.util.Properties;

/**
 * Performs live diagnostic checks against the JVM runtime and configured PostgreSQL DataSource.
 */
@Service
public class SystemHealthService {

    private static final String APP_NAME = "ShadowBase Control Plane";
    private static final String APP_VERSION = "0.1.0-SNAPSHOT";

    private final DataSource dataSource;

    public SystemHealthService(ObjectProvider<DataSource> dataSourceProvider) {
        this.dataSource = dataSourceProvider.getIfAvailable();
    }

    public SystemHealthResponse inspectSystemHealth() {
        RuntimeInfo runtimeInfo = readRuntimeInfo();
        DatabaseStatus databaseStatus = probeMetadataDatabase();
        String overallStatus = "UP".equals(databaseStatus.status()) ? "ONLINE" : "DEGRADED";

        return new SystemHealthResponse(
                APP_NAME,
                APP_VERSION,
                overallStatus,
                runtimeInfo,
                databaseStatus,
                buildModuleStatuses(),
                Instant.now()
        );
    }

    private RuntimeInfo readRuntimeInfo() {
        Runtime runtime = Runtime.getRuntime();
        long usedMb = (runtime.totalMemory() - runtime.freeMemory()) / (1024 * 1024);
        long maxMb = runtime.maxMemory() / (1024 * 1024);
        return new RuntimeInfo(
                System.getProperty("java.version"),
                System.getProperty("os.name"),
                usedMb,
                maxMb,
                runtime.availableProcessors()
        );
    }

    private DatabaseStatus probeMetadataDatabase() {
        if (dataSource == null) {
            return new DatabaseStatus("UNCONFIGURED", "PostgreSQL", "No DataSource bean registered");
        }
        try (Connection connection = dataSource.getConnection()) {
            if (!connection.isValid(2)) {
                return new DatabaseStatus("DOWN", "PostgreSQL", "Connection validation timed out");
            }
            DatabaseMetaData metaData = connection.getMetaData();
            String engine = metaData.getDatabaseProductName() + " " + metaData.getDatabaseProductVersion();
            return new DatabaseStatus("UP", engine, "Metadata store reachable via JDBC");
        } catch (SQLException ex) {
            return new DatabaseStatus("DOWN", "PostgreSQL", resolveFailureDetail(ex));
        }
    }

    private String resolveFailureDetail(SQLException ex) {
        if (ex instanceof SQLTransientConnectionException && dataSource instanceof HikariDataSource hikari
                && hikari.getJdbcUrl() != null) {
            Properties props = new Properties();
            if (hikari.getUsername() != null) {
                props.setProperty("user", hikari.getUsername());
            }
            if (hikari.getPassword() != null) {
                props.setProperty("password", hikari.getPassword());
            }
            props.setProperty("connectTimeout", "2");
            props.setProperty("socketTimeout", "2");
            try (Connection direct = DriverManager.getConnection(hikari.getJdbcUrl(), props)) {
                if (direct.isValid(1)) {
                    return "Direct JDBC probe succeeded while pool timed out";
                }
            } catch (SQLException directEx) {
                return deepestMessage(directEx);
            }
        }
        return deepestMessage(ex);
    }

    private String deepestMessage(Throwable throwable) {
        Throwable current = throwable;
        while (current.getCause() != null && current.getCause() != current) {
            current = current.getCause();
        }
        return current.getMessage() != null ? current.getMessage() : throwable.getMessage();
    }

    private List<ModuleStatus> buildModuleStatuses() {
        return List.of(
                new ModuleStatus("system", "Control Plane & Health Telemetry", "Phase 1", "ACTIVE",
                        "Spring Boot 3.2 REST API, global exception handling, and real JDBC diagnostics."),
                new ModuleStatus("connections", "Database Connection Management", "Phase 2", "PLANNED",
                        "Register, test, and isolate PostgreSQL connection profiles."),
                new ModuleStatus("sandbox", "Testcontainers Sandbox Orchestrator", "Phase 3", "PLANNED",
                        "Provision ephemeral isolated PostgreSQL containers with logical WAL enabled."),
                new ModuleStatus("migrations", "Schema Migration & Monaco SQL Studio", "Phase 4", "PLANNED",
                        "Validate and execute DDL migrations against sandbox databases."),
                new ModuleStatus("cdc", "Debezium CDC & Kafka Event Streaming", "Phase 5", "PLANNED",
                        "Capture row-level WAL events and stream changes through Apache Kafka."),
                new ModuleStatus("replay", "SQL Traffic Replay & Error Monitoring", "Phase 6", "PLANNED",
                        "Replay representative SQL workloads and capture PostgreSQL SQLSTATE errors."),
                new ModuleStatus("reports", "Migration Evaluation & Risk Reports", "Phase 7", "PLANNED",
                        "Score migration safety, lock risk, and generate exportable readiness reports.")
        );
    }
}
