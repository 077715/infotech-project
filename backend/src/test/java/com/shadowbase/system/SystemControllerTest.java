package com.shadowbase.system;

import com.shadowbase.system.controller.SystemController;
import com.shadowbase.system.dto.SystemHealthResponse;
import com.shadowbase.system.dto.SystemHealthResponse.DatabaseStatus;
import com.shadowbase.system.dto.SystemHealthResponse.ModuleStatus;
import com.shadowbase.system.dto.SystemHealthResponse.RuntimeInfo;
import com.shadowbase.system.service.SystemHealthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SystemController.class)
class SystemControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private SystemHealthService systemHealthService;

    @Test
    void getSystemHealthReturnsStructuredDiagnosticSnapshot() throws Exception {
        SystemHealthResponse response = new SystemHealthResponse(
                "ShadowBase Control Plane",
                "0.1.0-SNAPSHOT",
                "DEGRADED",
                new RuntimeInfo("21.0.9", "Windows 11", 64, 512, 8),
                new DatabaseStatus("DOWN", "PostgreSQL", "Connection refused"),
                List.of(new ModuleStatus("system", "Control Plane", "Phase 1", "ACTIVE", "Ready")),
                Instant.now()
        );
        when(systemHealthService.inspectSystemHealth()).thenReturn(response);

        mockMvc.perform(get("/api/v1/system/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.application").value("ShadowBase Control Plane"))
                .andExpect(jsonPath("$.data.overallStatus").value("DEGRADED"))
                .andExpect(jsonPath("$.data.metadataDatabase.status").value("DOWN"))
                .andExpect(jsonPath("$.data.modules[0].id").value("system"));
    }
}
