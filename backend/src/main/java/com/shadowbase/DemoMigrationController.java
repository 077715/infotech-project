
package com.shadowbase;

import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/demo")
@CrossOrigin(origins = "http://localhost:5173")
public class DemoMigrationController {

    private final JdbcTemplate jdbc;

    public DemoMigrationController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @PostMapping("/migrate")
    @Transactional
    public Map<String, Object> migrate() {

        jdbc.execute("""
            CREATE SCHEMA IF NOT EXISTS shadowbase_demo
            """);

        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS
            shadowbase_demo.source_orders (
                id INTEGER PRIMARY KEY,
                customer VARCHAR(100),
                amount NUMERIC(10,2)
            )
            """);

        jdbc.execute("""
            INSERT INTO shadowbase_demo.source_orders
            (id, customer, amount)
            VALUES
            (1, 'Amit', 1500),
            (2, 'Rahul', 2500),
            (3, 'Priya', 3500)
            ON CONFLICT (id) DO NOTHING
            """);

        jdbc.execute("""
            DROP TABLE IF EXISTS
            shadowbase_demo.shadow_orders
            """);

        jdbc.execute("""
            CREATE TABLE shadowbase_demo.shadow_orders
            (LIKE shadowbase_demo.source_orders
            INCLUDING ALL)
            """);

        jdbc.execute("""
            INSERT INTO shadowbase_demo.shadow_orders
            SELECT * FROM shadowbase_demo.source_orders
            """);

        jdbc.execute("""
            ALTER TABLE shadowbase_demo.shadow_orders
            ADD COLUMN settlement_currency
            VARCHAR(3) DEFAULT 'USD'
            """);

        Long sourceRows = jdbc.queryForObject(
            "SELECT COUNT(*) FROM shadowbase_demo.source_orders",
            Long.class
        );

        Long shadowRows = jdbc.queryForObject(
            "SELECT COUNT(*) FROM shadowbase_demo.shadow_orders",
            Long.class
        );

        Long mismatches = jdbc.queryForObject("""
            SELECT COUNT(*) FROM (
                (
                    SELECT id, customer, amount
                    FROM shadowbase_demo.source_orders
                    EXCEPT
                    SELECT id, customer, amount
                    FROM shadowbase_demo.shadow_orders
                )
                UNION ALL
                (
                    SELECT id, customer, amount
                    FROM shadowbase_demo.shadow_orders
                    EXCEPT
                    SELECT id, customer, amount
                    FROM shadowbase_demo.source_orders
                )
            ) AS differences
            """, Long.class);

        boolean sourceUnchanged =
            !hasCurrencyColumn("source_orders");

        boolean shadowUpdated =
            hasCurrencyColumn("shadow_orders");

        if (!sourceRows.equals(shadowRows)
                || mismatches != 0
                || !sourceUnchanged
                || !shadowUpdated) {
            throw new IllegalStateException(
                "Migration validation failed"
            );
        }

        return Map.of(
            "status", "SUCCESS",
            "message", "Shadow migration validated",
            "sourceRows", sourceRows,
            "shadowRows", shadowRows,
            "mismatches", mismatches,
            "sourceUnchanged", sourceUnchanged,
            "shadowUpdated", shadowUpdated
        );
    }

    private boolean hasCurrencyColumn(String table) {
        return Boolean.TRUE.equals(
            jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1
                    FROM information_schema.columns
                    WHERE table_schema = 'shadowbase_demo'
                    AND table_name = ?
                    AND column_name =
                        'settlement_currency'
                )
                """, Boolean.class, table)
        );
    }
}
