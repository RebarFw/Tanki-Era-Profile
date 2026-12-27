import com.squareup.moshi.JsonAdapter;
import com.squareup.moshi.Moshi;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Element;

public final class ProfileExport {
    private static final JsonAdapter<Map> JSON = new Moshi.Builder().build().adapter(Map.class);
    private static final String READY = "ERA_ACCOUNT_DATABASE_READY ";
    private static final String ACCOUNTS = """
        SELECT id, username, score, totalKills, totalDeaths, healthUsed, armorUsed,
               doubleDamageUsed, nitroUsed, minesUsed, equipment_weapon_id, equipment_hull_id,
               equipment_paint_id, equipment_protection_slots,
               COALESCE(booster.activations, 0) AS boosterUsed,
               COALESCE(lifeguard.activations, 0) AS lifeguardUsed,
               EXISTS (SELECT 1 FROM PUBLIC.garage_items s
                       WHERE s.user_id = u.id AND s.dtype = 'subscription'
                         AND s.itemName = 'premium_effect' AND s.endTime >= ?) AS premium
        FROM PUBLIC.users u
        LEFT JOIN PUBLIC.era_drone_usage booster
          ON booster.user_id = u.id AND booster.drone_id = 'drone_booster'
        LEFT JOIN PUBLIC.era_drone_usage lifeguard
          ON lifeguard.user_id = u.id AND lifeguard.drone_id = 'drone_lifeguard'
        """;
    private static final String ITEMS = """
        SELECT user_id, dtype, itemName, modificationIndex FROM PUBLIC.garage_items
        WHERE dtype IN ('weapon', 'hull', 'paint', 'protection')
        """;

    private static int databasePort(Path runtime) throws IOException {
        var state = JSON.fromJson(Files.readString(runtime.resolve("state.json")));
        long pid = ((Number) state.get("account_pid")).longValue();
        long age = Instant.now().getEpochSecond() - ((Number) state.get("sampled")).longValue();
        if (pid <= 0 || age < -5 || age > 120 || !ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false)) {
            throw new IOException("No active account service");
        }
        Path current;
        try (var runs = Files.list(runtime)) {
            current = runs.filter(path -> path.getFileName().toString().startsWith("run-"))
                .max(Path::compareTo).orElseThrow();
        }
        try (var lines = Files.lines(current.resolve("account.log"))) {
            String ready = lines.limit(10000).filter(line -> line.startsWith(READY)).findFirst().orElseThrow();
            var details = JSON.fromJson(ready.substring(READY.length()));
            int port = ((Number) details.get("port")).intValue();
            if (pid != ((Number) details.get("pid")).longValue() || port < 1 || port > 65535) {
                throw new IOException("Account service changed");
            }
            return port;
        }
    }

    private static Properties databaseSettings() throws Exception {
        var settings = new Properties();
        var factory = DocumentBuilderFactory.newInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        try (var stream = ProfileExport.class.getResourceAsStream("/META-INF/persistence.xml")) {
            var properties = factory.newDocumentBuilder().parse(stream).getElementsByTagName("property");
            for (int index = 0; index < properties.getLength(); index++) {
                var property = (Element) properties.item(index);
                String key = switch (property.getAttribute("name")) {
                    case "hibernate.hikari.username" -> "user";
                    case "hibernate.hikari.password" -> "password";
                    default -> null;
                };
                if (key != null) settings.setProperty(key, property.getAttribute("value"));
            }
        }
        if (settings.size() != 2) throw new IOException("Game database configuration unavailable");
        return settings;
    }

    private static List<Map<String, Object>> profiles(int port, Instant now) throws Exception {
        var profiles = new LinkedHashMap<Integer, Map<String, Object>>();
        var garages = new LinkedHashMap<Integer, List<List<Object>>>();
        var url = "jdbc:h2:tcp://127.0.0.1:" + port + "/./protanki-database;IFEXISTS=TRUE";
        try (var database = DriverManager.getConnection(url, databaseSettings())) {
            database.setReadOnly(true);
            database.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
            database.setAutoCommit(false);
            try (var accounts = database.prepareStatement(ACCOUNTS);
                 var items = database.createStatement()) {
                accounts.setQueryTimeout(10);
                items.setQueryTimeout(10);
                // The game requires at least one full second of Premium remaining.
                accounts.setLong(1, now.plusSeconds(1).toEpochMilli());
                try (var rows = accounts.executeQuery()) {
                    while (rows.next()) {
                        int id = rows.getInt("id");
                        var profile = new LinkedHashMap<String, Object>();
                        profile.put("username", rows.getString("username"));
                        profile.put("xp", rows.getInt("score"));
                        profile.put("premium", rows.getBoolean("premium"));
                        profile.put("kills", rows.getInt("totalKills"));
                        profile.put("deaths", rows.getInt("totalDeaths"));
                        profile.put("supplies", Map.of(
                            "health", rows.getInt("healthUsed"), "armor", rows.getInt("armorUsed"),
                            "double_damage", rows.getInt("doubleDamageUsed"), "n2o", rows.getInt("nitroUsed"),
                            "mine", rows.getInt("minesUsed"),
                            "drone_booster", rows.getLong("boosterUsed"),
                            "drone_lifeguard", rows.getLong("lifeguardUsed")));
                        var equipped = new LinkedHashMap<String, Object>();
                        for (var type : List.of("weapon", "hull", "paint")) {
                            equipped.put(type, rows.getString("equipment_" + type + "_id"));
                        }
                        String slots = rows.getString("equipment_protection_slots");
                        equipped.put("protection", slots == null ? List.of() : Arrays.stream(slots.split(","))
                            .map(String::strip).filter(slot -> !slot.isBlank()).distinct().toList());
                        profile.put("equipped", equipped);
                        var garage = new ArrayList<List<Object>>();
                        garages.put(id, garage);
                        profile.put("items", garage);
                        profiles.put(id, profile);
                    }
                }
                try (var rows = items.executeQuery(ITEMS)) {
                    while (rows.next()) {
                        var garage = garages.get(rows.getInt("user_id"));
                        if (garage != null) garage.add(List.of(rows.getString("dtype"), rows.getString("itemName"),
                            rows.getInt("modificationIndex")));
                    }
                }
            } finally {
                database.rollback();
            }
        }
        if (profiles.isEmpty() || garages.values().stream().allMatch(List::isEmpty)) {
            throw new IOException("Missing account or garage data");
        }
        return List.copyOf(profiles.values());
    }

    public static void main(String[] args) throws Exception {
        var target = Path.of(args[1]);
        var now = Instant.now();
        var players = profiles(databasePort(Path.of(args[0])), now);
        var payload = JSON.toJson(Map.of("updatedAt", now.getEpochSecond(), "players", players));
        var temporary = Files.createTempFile(target.getParent(), ".players-", ".tmp");
        try {
            Files.writeString(temporary, payload);
            Files.setPosixFilePermissions(temporary, PosixFilePermissions.fromString("rw-r--r--"));
            Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
        System.out.println("Public profile snapshot published: " + players.size() + " players");
    }
}
