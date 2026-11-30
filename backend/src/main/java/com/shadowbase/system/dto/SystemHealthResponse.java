package com.shadowbase.system.dto;

import java.time.Instant;
import java.util.List;

/**
 * Live diagnostic snapshot of the ShadowBase backend, database connectivity, and module readiness.
 */
public record SystemHealthResponse(
        String application,
        String version,
        String overallStatus,
        RuntimeInfo runtime,
        DatabaseStatus metadataDatabase,
        List<ModuleStatus> modules,
        Instant checkedAt
) {
    public record RuntimeInfo(
            String javaVersion,
            String osName,
            long usedMemoryMb,
            long maxMemoryMb,
            int availableProcessors
    ) {}

    public record DatabaseStatus(
            String status,
            String engine,
            String detail
    ) {}

    public record ModuleStatus(
            String id,
            String name,
            String phase,
            String status,
            String description
    ) {}
}
