package com.shadowbase.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import javax.sql.DataSource;
import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class MetadataSchemaInitializerTest {

    @Test
    @SuppressWarnings("unchecked")
    void doesNotThrowWhenDatabaseIsOfflineAtStartup() throws Exception {
        DataSource dataSource = mock(DataSource.class);
        when(dataSource.getConnection()).thenThrow(new SQLException("Connection refused"));

        ObjectProvider<DataSource> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(dataSource);

        MetadataSchemaInitializer initializer = new MetadataSchemaInitializer(provider);
        assertThatCode(initializer::initializeSchemaIfDatabaseAvailable).doesNotThrowAnyException();
    }
}
