package com.shadowbase.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;

/**
 * Applies ShadowBase metadata DDL when PostgreSQL is reachable without blocking startup if offline.
 */
@Component
public class MetadataSchemaInitializer {

    private static final Logger log = LoggerFactory.getLogger(MetadataSchemaInitializer.class);

    private final DataSource dataSource;

    public MetadataSchemaInitializer(ObjectProvider<DataSource> dataSourceProvider) {
        this.dataSource = dataSourceProvider.getIfAvailable();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void initializeSchemaIfDatabaseAvailable() {
        if (dataSource == null) {
            return;
        }
        try (Connection connection = dataSource.getConnection()) {
            if (connection.isValid(2)) {
                ResourceDatabasePopulator populator = new ResourceDatabasePopulator(new ClassPathResource("schema.sql"));
                populator.populate(connection);
                log.info("ShadowBase metadata schema verified in PostgreSQL.");
            }
        } catch (Exception ex) {
            log.warn("Metadata PostgreSQL is not reachable at startup ({}). Control plane running in DEGRADED mode.",
                    ex.getMessage());
        }
    }
}
