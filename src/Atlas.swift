import Foundation

func searchAtlas(_ input: String) throws -> [[Any]] {
    let key = input.trimmingCharacters(in: .whitespacesAndNewlines).folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: Locale(identifier:"en_US_POSIX")).lowercased()
    guard key.count >= 2, key.count <= 120 else { return [] }
    guard let path = Bundle.main.path(forResource:"places", ofType:"sqlite") else { throw ChartError("The offline atlas is missing.") }
    var db: OpaquePointer?
    guard sqlite3_open_v2(path, &db, SQLITE_OPEN_READONLY, nil) == SQLITE_OK else {
        sqlite3_close(db); throw ChartError("The offline atlas could not be opened.")
    }
    defer { sqlite3_close(db) }
    var results: [[Any]] = []
    var ids = Set<Int64>()
    // Prioritise exact matches by population. The prefix scan stays bounded.
    for condition in ["term = ? ORDER BY pop DESC LIMIT 16", "term >= ? AND term < ? ORDER BY term, pop DESC LIMIT 64"] {
        let sql = "SELECT p.id,p.name,p.country,p.lat,p.lon,p.zone,p.admin1 FROM (SELECT id FROM lookup WHERE " + condition + ") AS hits JOIN place p ON p.id=hits.id"
        var statement: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { throw ChartError("Place lookup failed.") }
        defer { sqlite3_finalize(statement) }
        let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
        sqlite3_bind_text(statement, 1, key, -1, transient)
        if sqlite3_bind_parameter_count(statement) == 2 { sqlite3_bind_text(statement, 2, key+"\u{10ffff}", -1, transient) }
        while sqlite3_step(statement) == SQLITE_ROW {
            guard ids.insert(sqlite3_column_int64(statement,0)).inserted else { continue }
            func text(_ i: Int32) -> String { String(cString:sqlite3_column_text(statement,i)) }
            let country = Locale(identifier:"en").localizedString(forRegionCode:text(2)) ?? text(2)
            results.append([text(1), country, sqlite3_column_double(statement,3), sqlite3_column_double(statement,4), text(5), text(6)])
            if results.count >= 12 { return results }
        }
    }
    return results
}
