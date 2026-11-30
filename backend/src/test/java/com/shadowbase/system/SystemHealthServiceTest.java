package com.shadowbase.system;

import com.shadowbase.system.dto.SystemHealthResponse;
import com.shadowbase.system.service.SystemHealthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SystemHealthServiceTest {

    @SuppressWarnings("unchecked")
    private ObjectProvider<DataSource> providerReturning(DataSource dataSource) {
        ObjectProvider<DataSource> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(dataSource);
        return provider;
    }

    @Test
    void reportsOnlineWhenPostgreSqlConnectionIsValid() throws Exception {
        DataSource dataSource = mock(DataSource.class);
        Connection connection = mock(Connection.class);
        DatabaseMetaData metaData = mock(DatabaseMetaData.class);

        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(connection.getMetaData()).thenReturn(metaData);
        when(metaData.getDatabaseProductName()).thenReturn("PostgreSQL");
        when(metaData.getDatabaseProductVersion()).thenReturn("16.4");

        SystemHealthService service = new SystemHealthService(providerReturning(dataSource));
        SystemHealthResponse response = service.inspectSystemHealth();

        assertThat(response.overallStatus()).isEqualTo("ONLINE");
        assertThat(response.metadataDatabase().status()).isEqualTo("UP");
        assertThat(response.metadataDatabase().engine()).isEqualTo("PostgreSQL 16.4");
        assertThat(response.modules()).hasSize(7);
    }

    @Test
    void reportsDegradedWhenDatabaseIsUnreachable() throws Exception {
        DataSource dataSource = mock(DataSource.class);
        when(dataSource.getConnection()).thenThrow(new SQLException("Connection refused"));

        SystemHealthService service = new SystemHealthService(providerReturning(dataSource));
        SystemHealthResponse response = service.inspectSystemHealth();

        assertThat(response.overallStatus()).isEqualTo("DEGRADED");
        assertThat(response.metadataDatabase().status()).isEqualTo("DOWN");
        assertThat(response.metadataDatabase().detail()).contains("Connection refused");
    }
}
