package com.shadowbase.system.controller;

import com.shadowbase.common.api.ApiResponse;
import com.shadowbase.system.dto.SystemHealthResponse;
import com.shadowbase.system.service.SystemHealthService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes live backend health, runtime diagnostics, and ShadowBase module readiness.
 */
@RestController
@RequestMapping("/api/v1/system")
public class SystemController {

    private final SystemHealthService systemHealthService;

    public SystemController(SystemHealthService systemHealthService) {
        this.systemHealthService = systemHealthService;
    }

    @GetMapping("/health")
    public ApiResponse<SystemHealthResponse> getSystemHealth() {
        return ApiResponse.ok("System health snapshot retrieved", systemHealthService.inspectSystemHealth());
    }
}
