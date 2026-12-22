package com.shadowbase.lab;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;

@RestController
@RequestMapping("/api/lab")
public class LabController {
    private static final String SCHEMA = "shadowbase_lab";
    private static final String SOURCE = SCHEMA + ".source_orders";
    private static final String SHADOW = SCHEMA + ".shadow_orders";
    private static final String AUDIT = SCHEMA + ".migration_history";
    private static final Set<String> BASE = Set.of("id", "customer", "amount");
    private static final Map<String,String> TYPES = Map.of(
        "TEXT", "TEXT", "VARCHAR", "VARCHAR(64)", "INTEGER", "INTEGER",
        "DECIMAL", "NUMERIC(12,2)", "BOOLEAN", "BOOLEAN");
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private boolean initialized;

    public LabController(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(manager);
        this.tx.setTimeout(15);
    }

    private void lock() {
        jdbc.execute("SELECT pg_advisory_xact_lock(734261091)");
        jdbc.execute("SET LOCAL lock_timeout = '3s'");
        jdbc.execute("SET LOCAL statement_timeout = '8s'");
    }

    // All lab objects are separate from the original fixed demo and metadata.
    // The schema is initialized lazily so startup still works when PostgreSQL is offline.
    private void ensure() {
        if (initialized) return;
        tx.executeWithoutResult(status -> {
            lock();
            jdbc.execute("CREATE SCHEMA IF NOT EXISTS " + SCHEMA);
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS shadowbase_lab.migration_history (
                    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                    operation VARCHAR(32) NOT NULL,
                    column_name VARCHAR(64) NOT NULL,
                    data_type VARCHAR(64) NOT NULL,
                    phase VARCHAR(32) NOT NULL,
                    status VARCHAR(16) NOT NULL,
                    version_before BIGINT NOT NULL,
                    version_after BIGINT NOT NULL,
                    duration_ms BIGINT NOT NULL,
                    message TEXT NOT NULL,
                    reversed BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
                """);
            boolean sourceExists = exists("source_orders");
            boolean shadowExists = exists("shadow_orders");
            if (sourceExists != shadowExists)
                throw new IllegalStateException("Lab tables are incomplete. Inspect them before continuing.");
            if (!sourceExists) {
                if (count("SELECT COUNT(*) FROM " + AUDIT) != 0)
                    throw new IllegalStateException("Lab history exists without its tables. Restoration is required.");
                jdbc.execute("""
                    CREATE TABLE shadowbase_lab.source_orders (
                        id INTEGER PRIMARY KEY,
                        customer VARCHAR(100) NOT NULL,
                        amount NUMERIC(10,2) NOT NULL
                    )
                    """);
                jdbc.execute("""
                    INSERT INTO shadowbase_lab.source_orders VALUES
                        (1,'Amit',1500),(2,'Rahul',2500),(3,'Priya',3500),
                        (4,'Neha',1250),(5,'Arjun',4800),(6,'Meera',950)
                    """);
                jdbc.execute("CREATE TABLE " + SHADOW + " (LIKE " + SOURCE + " INCLUDING ALL)");
                jdbc.execute("INSERT INTO " + SHADOW + " SELECT * FROM " + SOURCE);
            }
        });
        initialized = true;
    }

    private boolean exists(String table) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
            "SELECT to_regclass(?) IS NOT NULL", Boolean.class, SCHEMA + "." + table));
    }

    private long count(String sql) {
        Long result = jdbc.queryForObject(sql, Long.class);
        return result == null ? 0L : result;
    }

    private long version() {
        return count("SELECT COALESCE(MAX(version_after),0) FROM " + AUDIT);
    }

    private List<Map<String,Object>> columns(String table) {
        return jdbc.queryForList("""
            SELECT column_name, data_type, character_maximum_length,
                numeric_precision, numeric_scale, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_schema = ? AND table_name = ?
            ORDER BY ordinal_position
            """, SCHEMA, table);
    }

    private Set<String> names(List<Map<String,Object>> columns) {
        Set<String> result = new LinkedHashSet<>();
        columns.forEach(c -> result.add(c.get("column_name").toString()));
        return result;
    }

    private Map<String,Object> validateData() {
        var sourceColumns = columns("source_orders");
        var shadowColumns = columns("shadow_orders");
        var sourceNames = names(sourceColumns);
        var shadowNames = names(shadowColumns);
        boolean sourceShape = sourceNames.equals(BASE)
            && sourceColumns.stream().anyMatch(c -> "id".equals(c.get("column_name")) && "integer".equals(c.get("data_type")))
            && sourceColumns.stream().anyMatch(c -> "customer".equals(c.get("column_name")) && "character varying".equals(c.get("data_type")) && Objects.equals(c.get("character_maximum_length"),100))
            && sourceColumns.stream().anyMatch(c -> "amount".equals(c.get("column_name")) && "numeric".equals(c.get("data_type")) && Objects.equals(c.get("numeric_precision"),10) && Objects.equals(c.get("numeric_scale"),2));
        boolean commonShape = sourceColumns.equals(shadowColumns.stream()
            .filter(c -> BASE.contains(c.get("column_name"))).toList());
        Set<String> expected = new HashSet<>(BASE);
        expected.addAll(jdbc.queryForList("SELECT column_name FROM " + AUDIT
            + " WHERE operation='ADD_COLUMN' AND status='SUCCESS' AND reversed=FALSE", String.class));
        boolean trackedSchema = expected.equals(shadowNames);
        long sourceRows = count("SELECT COUNT(*) FROM " + SOURCE);
        long shadowRows = count("SELECT COUNT(*) FROM " + SHADOW);
        long mismatches = -1;
        if (sourceNames.containsAll(BASE) && shadowNames.containsAll(BASE) && commonShape) {
            mismatches = count("""
                SELECT COUNT(*) FROM (
                  (SELECT id,customer,amount FROM shadowbase_lab.source_orders
                   EXCEPT ALL SELECT id,customer,amount FROM shadowbase_lab.shadow_orders)
                  UNION ALL
                  (SELECT id,customer,amount FROM shadowbase_lab.shadow_orders
                   EXCEPT ALL SELECT id,customer,amount FROM shadowbase_lab.source_orders)
                ) differences
                """);
        }
        return Map.of("sourceRows",sourceRows,"shadowRows",shadowRows,
            "mismatches",mismatches,"sourceSchemaUnchanged",sourceShape,
            "commonSchemaMatches",commonShape,"trackedColumnsMatch",trackedSchema,
            "valid", sourceShape && commonShape && trackedSchema && sourceRows == shadowRows && mismatches == 0);
    }

    private void requireValid() {
        if (!Boolean.TRUE.equals(validateData().get("valid")))
            throw new IllegalArgumentException("Validation failed: baseline data or tracked schema differs.");
    }

    @GetMapping("/state")
    public synchronized Map<String,Object> state() {
        ensure();
        return tx.execute(status -> {
            lock();
            var result = new LinkedHashMap<String,Object>();
            result.put("database", jdbc.queryForObject("SELECT current_setting('server_version')",String.class));
            result.put("version",version());
            result.put("validation",validateData());
            result.put("sourceColumns",columns("source_orders"));
            result.put("shadowColumns",columns("shadow_orders"));
            result.put("sourceRows",jdbc.queryForList("SELECT * FROM " + SOURCE + " ORDER BY id LIMIT 100"));
            result.put("shadowRows",jdbc.queryForList("SELECT * FROM " + SHADOW + " ORDER BY id LIMIT 100"));
            result.put("history",jdbc.queryForList("SELECT * FROM " + AUDIT + " ORDER BY id DESC LIMIT 100"));
            var eligible = latestActive();
            result.put("rollbackEligible",eligible.isEmpty() ? null : eligible.getFirst());
            result.put("stats",jdbc.queryForMap("""
                SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE operation='ADD_COLUMN' AND status='SUCCESS') AS applied,
                  COUNT(*) FILTER (WHERE status='FAILED') AS failed,
                  COUNT(*) FILTER (WHERE operation='ROLLBACK' AND status='SUCCESS') AS rollbacks,
                  COUNT(*) FILTER (WHERE operation='READ_TEST' AND status='SUCCESS') AS read_tests
                FROM shadowbase_lab.migration_history
                """));
            return result;
        });
    }

    @GetMapping("/validate")
    public synchronized Map<String,Object> validate() {
        ensure();
        return tx.execute(status -> { lock(); return validateData(); });
    }

    public record MigrationRequest(String column, String type, String backfill) {}

    private static String identifier(String column) {
        if (column == null || !column.matches("[a-z][a-z0-9_]{0,39}")
                || BASE.contains(column) || column.startsWith("sb_"))
            throw new IllegalArgumentException("Use a new lowercase column name (letters, digits, underscores; max 40).");
        return "\"" + column + "\"";
    }

    private static Object parseValue(String type, String value) {
        if (value == null || value.isBlank()) return null;
        if (value.length() > 500) throw new IllegalArgumentException("Backfill value is too long.");
        try {
            return switch (type) {
                case "TEXT" -> value;
                case "VARCHAR" -> {
                    if (value.length() > 64) throw new NumberFormatException();
                    yield value;
                }
                case "INTEGER" -> Integer.valueOf(value);
                case "DECIMAL" -> {
                    BigDecimal d = new BigDecimal(value).setScale(2, java.math.RoundingMode.UNNECESSARY);
                    if (d.precision() > 12) throw new NumberFormatException();
                    yield d;
                }
                case "BOOLEAN" -> {
                    if (!value.equalsIgnoreCase("true") && !value.equalsIgnoreCase("false"))
                        throw new NumberFormatException();
                    yield Boolean.valueOf(value);
                }
                default -> throw new NumberFormatException();
            };
        } catch (ArithmeticException | NumberFormatException e) {
            throw new IllegalArgumentException("Backfill value does not fit the selected data type.");
        }
    }

    private long elapsed(long start) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
    }

    private void audit(String op,String column,String type,String phase,String status,
                       long before,long after,long duration,String message) {
        jdbc.update("INSERT INTO " + AUDIT + """
            (operation,column_name,data_type,phase,status,version_before,version_after,duration_ms,message)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,op,column,type,phase,status,before,after,duration,message);
    }

    private String safeMessage(RuntimeException e) {
        if (e instanceof IllegalArgumentException) return e.getMessage();
        return "Database operation aborted and rolled back. Inspect backend logs for diagnostics.";
    }

    private Map<String,Object> failure(String op,String column,String type,String phase,long start,RuntimeException e) {
        String message = safeMessage(e);
        boolean logged = false;
        try {
            tx.executeWithoutResult(status -> {
                lock();
                long v = version();
                String name = column == null ? "" : column.substring(0,Math.min(column.length(),64));
                String dataType = type == null ? "" : type.substring(0,Math.min(type.length(),64));
                audit(op,name,dataType,phase,"FAILED",v,v,elapsed(start),message);
            });
            logged = true;
        } catch (RuntimeException ignored) {
            // If PostgreSQL is unreachable, do not pretend the failure was persisted.
        }
        return Map.of("status","FAILED","message",message,"logged",logged);
    }

    @PostMapping("/migrate")
    public synchronized Map<String,Object> migrate(@RequestBody MigrationRequest request) {
        ensure();
        long start = System.nanoTime();
        String name = request.column();
        String type = request.type();
        String phase = request.backfill() == null || request.backfill().isBlank() ? "EXPAND" : "EXPAND + MIGRATE";
        try {
            String column = identifier(name);
            String sqlType = type == null ? null : TYPES.get(type);
            if (sqlType == null) throw new IllegalArgumentException("Unsupported data type.");
            Object value = parseValue(type,request.backfill());
            return tx.execute(status -> {
                lock();
                requireValid();
                if (names(columns("shadow_orders")).contains(name))
                    throw new IllegalArgumentException("This column already exists.");
                long previous = version();
                jdbc.execute("ALTER TABLE " + SHADOW + " ADD COLUMN " + column + " " + sqlType);
                long backfilled = 0;
                if (value != null) backfilled = jdbc.update("UPDATE " + SHADOW + " SET " + column + " = ?",value);
                String message = "Added nullable " + name + "; backfilled " + backfilled + " rows.";
                // Audit is in the same transaction, so schema validation includes this change.
                audit("ADD_COLUMN",name,sqlType,phase,"SUCCESS",previous,previous+1,elapsed(start),message);
                requireValid();
                return Map.of("status","SUCCESS","message",message,"version",previous+1,"backfilled",backfilled);
            });
        } catch (RuntimeException e) {
            return failure("ADD_COLUMN",name,type,phase,start,e);
        }
    }

    private List<Map<String,Object>> latestActive() {
        return jdbc.queryForList("SELECT id,column_name,data_type FROM " + AUDIT
            + " WHERE operation='ADD_COLUMN' AND status='SUCCESS' AND reversed=FALSE ORDER BY id DESC LIMIT 1");
    }

    @PostMapping("/rollback/{id}")
    public synchronized Map<String,Object> rollback(@PathVariable("id") long id) {
        ensure();
        long start = System.nanoTime();
        try {
            return tx.execute(status -> {
                lock();
                requireValid();
                var eligible = latestActive();
                if (eligible.isEmpty() || ((Number)eligible.getFirst().get("id")).longValue() != id)
                    throw new IllegalArgumentException("Only the latest active additive migration can be reversed.");
                var entry = eligible.getFirst();
                String name = (String)entry.get("column_name");
                String type = (String)entry.get("data_type");
                long previous = version();
                jdbc.execute("ALTER TABLE " + SHADOW + " DROP COLUMN " + identifier(name) + " RESTRICT");
                jdbc.update("UPDATE " + AUDIT + " SET reversed=TRUE WHERE id=?",id);
                String message = "Removed " + name + " from the shadow table; prior column values are discarded.";
                audit("ROLLBACK",name,type,"ROLLBACK","SUCCESS",previous,previous+1,elapsed(start),message);
                requireValid();
                return Map.of("status","SUCCESS","message",message,"version",previous+1);
            });
        } catch (RuntimeException e) {
            return failure("ROLLBACK","migration_" + id,"","ROLLBACK",start,e);
        }
    }

    // The source reads happen on a different thread/connection WHILE shadow DDL
    // is held in an open transaction. This measures a local, isolated read probe,
    // not production traffic or a live cutover.
    @PostMapping("/read-test")
    public synchronized Map<String,Object> readTest() {
        ensure();
        long start = System.nanoTime();
        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            return tx.execute(status -> {
                lock();
                requireValid();
                long expectedRows = count("SELECT COUNT(*) FROM " + SOURCE);
                jdbc.execute("ALTER TABLE " + SHADOW + " ADD COLUMN sb_read_probe BOOLEAN");
                Future<List<Map<String,Object>>> future = executor.submit(() -> {
                    List<Map<String,Object>> reads = new ArrayList<>();
                    for (int i=0;i<8;i++) {
                        long began = System.nanoTime();
                        try {
                            // A transaction-local setting bounds the read, independently of DDL.
                            long rows = tx.execute(s -> {
                                jdbc.execute("SET LOCAL statement_timeout = '2s'");
                                return count("SELECT COUNT(*) FROM " + SOURCE);
                            });
                            reads.add(Map.of("attempt",i+1,"rows",rows,"durationMs",elapsed(began),"ok",rows==expectedRows));
                        } catch (RuntimeException ex) {
                            reads.add(Map.of("attempt",i+1,"rows",0,"durationMs",elapsed(began),"ok",false));
                        }
                    }
                    return reads;
                });
                List<Map<String,Object>> reads;
                try { reads = future.get(8,TimeUnit.SECONDS); }
                catch (InterruptedException ex) {
                    Thread.currentThread().interrupt(); future.cancel(true);
                    throw new IllegalArgumentException("Read probe interrupted.");
                } catch (ExecutionException | TimeoutException ex) {
                    future.cancel(true);
                    throw new IllegalArgumentException("Read probe did not complete within the time limit.");
                }
                jdbc.execute("ALTER TABLE " + SHADOW + " DROP COLUMN sb_read_probe RESTRICT");
                requireValid();
                long passed = reads.stream().filter(r -> Boolean.TRUE.equals(r.get("ok"))).count();
                long v = version();
                String outcome = passed == reads.size() ? "SUCCESS" : "FAILED";
                String message = passed + "/" + reads.size() + " source reads matched expected row count during shadow DDL.";
                audit("READ_TEST","sb_read_probe","BOOLEAN","READ TEST",outcome,v,v,elapsed(start),message);
                return Map.of("status",outcome,"message",message,"passed",passed,"attempts",reads.size(),"reads",reads);
            });
        } catch (RuntimeException e) {
            return failure("READ_TEST","sb_read_probe","BOOLEAN","READ TEST",start,e);
        } finally {
            executor.shutdownNow();
        }
    }
}
