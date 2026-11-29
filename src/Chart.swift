import Foundation

struct ChartError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

struct Input: Decodable {
    let day, clock, zone, occurrence: String
    let calendar, clockRule: String?
    let fixedOffset: Double?
    let latitude, longitude: Double
}
struct Chart: Encodable {
    let utc: String
    let offset: Int
    let positions: [Double]
}

func calculate(_ input: Input) throws -> Chart {
    guard input.latitude.isFinite, abs(input.latitude) < 90,
          input.longitude.isFinite, abs(input.longitude) <= 180 else {
        throw ChartError("Enter a latitude between the poles and a longitude from −180 to 180.")
    }
    let selectedZone: TimeZone?
    switch input.clockRule {
    case "mean": selectedZone = TimeZone(secondsFromGMT:Int((input.longitude * 240).rounded()))
    case "offset":
        guard let h = input.fixedOffset, h.isFinite, abs(h) <= 18 else { throw ChartError("Enter an offset between −18 and +18 hours.") }
        selectedZone = TimeZone(secondsFromGMT:Int((h * 3600).rounded()))
    default:
        guard !input.zone.hasPrefix("/"), input.zone.split(separator:"/").allSatisfy({ $0 != ".." && $0 != "." }) else { throw ChartError("Invalid time zone.") }
        let root = Bundle.main.resourceURL?.appendingPathComponent("python/lib/python3.11/site-packages/tzdata/zoneinfo")
        if let url = root?.appendingPathComponent(input.zone), let data = try? Data(contentsOf:url), data.starts(with:Data("TZif".utf8)) {
            selectedZone = NSTimeZone(name:input.zone,data:data) as TimeZone?
        } else { selectedZone = TimeZone(identifier:input.zone) }
    }
    guard let zone = selectedZone else {
        throw ChartError("Enter a time zone such as Asia/Kolkata.")
    }
    let time = input.clock.count == 5 ? input.clock + ":00" : input.clock
    var enteredDay = input.day
    if input.calendar == "Julian" {
        let parts = enteredDay.split(separator:"-").compactMap { Int32($0) }
        var y:Int32=0, m:Int32=0, d:Int32=0
        guard parts.count == 3, chart_convert_julian(parts[0],parts[1],parts[2],&y,&m,&d) == 0 else { throw ChartError("Enter a valid Julian calendar date.") }
        enteredDay = String(format:"%04d-%02d-%02d",y,m,d)
    }
    let stamp = enteredDay + " " + time
    let format = DateFormatter()
    format.locale = Locale(identifier: "en_US_POSIX")
    format.calendar = Calendar(identifier: .gregorian)
    format.timeZone = TimeZone(secondsFromGMT: 0)
    format.dateFormat = "yyyy-MM-dd HH:mm:ss"
    format.gregorianStartDate = Date.distantPast
    format.isLenient = false
    guard let wall = format.date(from: stamp), format.string(from: wall) == stamp,
          let year = Int(input.day.prefix(4)), (1550...2650).contains(year) else {
        throw ChartError("Enter a valid date from 1550 through 2650 and a local clock time.")
    }
    // Offsets on both sides of a clock transition give all candidate instants.
    let offsets = Set(stride(from: -48, through: 48, by: 4).map {
        zone.secondsFromGMT(for: wall.addingTimeInterval(Double($0 * 3600)))
    })
    let candidates = offsets.compactMap { offset -> Date? in
        let instant = wall.addingTimeInterval(Double(-offset))
        return zone.secondsFromGMT(for: instant) == offset ? instant : nil
    }.sorted()
    guard var moment = candidates.first else {
        throw ChartError("Clocks skipped this local time. Check the recorded time before continuing.")
    }
    if candidates.count > 1 {
        switch input.occurrence {
        case "first": break
        case "second": moment = candidates.last!
        default: throw ChartError("This local time occurred twice. Choose the first or second occurrence.")
        }
    }
    let jd = moment.timeIntervalSince1970 / 86400 + 2440587.5
    var values = [Double](repeating: 0, count: 10)
    guard let ephe = Bundle.main.resourceURL?.appendingPathComponent("ephe") else { throw ChartError("The planetary tables are missing.") }
    chart_ephemeris(ephe.path)
    guard chart_positions(jd, input.latitude, input.longitude, &values) == 0,
          values.allSatisfy({ $0.isFinite && (0..<360).contains($0) }) else {
        throw ChartError("The astronomy engine could not calculate this chart.")
    }
    return Chart(utc: ISO8601DateFormatter().string(from: moment),
                 offset: zone.secondsFromGMT(for: moment), positions: values)
}
