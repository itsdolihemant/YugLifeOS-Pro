package `in`.yugtools.yuglifepro

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * Read-only access to what the phone's Health Connect already holds: the watch's
 * own app writes into Health Connect, and this reads back out of it. Nothing is
 * ever written to Health Connect from here, and nothing leaves the phone.
 *
 * Every number is either a real reading or absent. A day with no records comes
 * back as null fields, never as a zero that looks like a reading.
 */
object HealthRead {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** The narrowest set that covers steps, sleep, heart rate, calories, distance and workouts. */
    val permissions: Set<String> = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    )

    private const val NOT_INSTALLED = HealthConnectClient.SDK_UNAVAILABLE
    private const val NEEDS_UPDATE = HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
    private const val READY = HealthConnectClient.SDK_AVAILABLE

    private fun status(ctx: Context): Int = try {
        HealthConnectClient.getSdkStatus(ctx)
    } catch (t: Throwable) {
        NOT_INSTALLED
    }

    /** What the screen needs before it asks anything: is Health Connect there, and what would be asked for. */
    fun statusJson(ctx: Context): String {
        val s = status(ctx)
        val o = JSONObject()
        o.put("status", s)
        o.put("ready", s == READY)
        o.put("needsInstall", s == NOT_INSTALLED)
        o.put("needsUpdate", s == NEEDS_UPDATE)
        val arr = JSONArray()
        permissions.forEach { arr.put(it) }
        o.put("permissions", arr)
        return o.toString()
    }

    /** Which of those the person has already allowed. */
    fun granted(ctx: Context, cb: JsonCb) {
        val s = status(ctx)
        if (s != READY) {
            cb.done(JSONObject().put("kind", "granted").put("status", s).put("ready", false).toString())
            return
        }
        scope.launch {
            val o = JSONObject().put("kind", "granted").put("status", s).put("ready", true)
            try {
                val client = HealthConnectClient.getOrCreate(ctx)
                val have = client.permissionController.getGrantedPermissions()
                val grantedArr = JSONArray()
                val missingArr = JSONArray()
                permissions.forEach { p ->
                    if (have.contains(p)) grantedArr.put(p) else missingArr.put(p)
                }
                o.put("granted", grantedArr)
                o.put("missing", missingArr)
                o.put("allGranted", missingArr.length() == 0)
            } catch (t: Throwable) {
                o.put("error", t.toString())
            }
            cb.done(o.toString())
        }
    }

    /** One window, ending now, [hours] long. A day counter (steps, calories, distance) is read from
     *  midnight, because that is what "today" means to the person reading it; heart rate, sleep and
     *  workouts are read over the whole window. Only what the phone actually holds is returned. */
    fun read(ctx: Context, hours: Int, cb: JsonCb) {
        val s = status(ctx)
        if (s != READY) {
            cb.done(JSONObject().put("kind", "read").put("status", s).put("ready", false).put("ok", false).toString())
            return
        }
        val span = if (hours in 1..168) hours else 24
        scope.launch {
            val out = JSONObject().put("kind", "read").put("status", s).put("ready", true)
            try {
                val client = HealthConnectClient.getOrCreate(ctx)
                val zone = ZoneId.systemDefault()
                val have = try {
                    client.permissionController.getGrantedPermissions()
                } catch (t: Throwable) {
                    emptySet<String>()
                }
                val missingArr = JSONArray()
                permissions.forEach { p -> if (!have.contains(p)) missingArr.put(p) }
                out.put("missing", missingArr)
                out.put("allGranted", missingArr.length() == 0)

                val rows = JSONArray()
                var anyReading = false
                val today = LocalDate.now(zone)
                val dayStart = today.atStartOfDay(zone).toInstant()
                val now = Instant.now()
                val from24 = now.minusSeconds(span.toLong() * 3600L)
                val row = JSONObject().put("date", today.toString())

                val steps = metric { client.aggregate(
                    AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(dayStart, now))
                )[StepsRecord.COUNT_TOTAL] }
                if (steps != null) { row.put("steps", steps); anyReading = true } else row.put("steps", JSONObject.NULL)

                val distance = metric { client.aggregate(
                    AggregateRequest(setOf(DistanceRecord.DISTANCE_TOTAL), TimeRangeFilter.between(dayStart, now))
                )[DistanceRecord.DISTANCE_TOTAL]?.inMeters }
                if (distance != null) { row.put("distanceM", distance); anyReading = true } else row.put("distanceM", JSONObject.NULL)

                val energy = metric { client.aggregate(
                    AggregateRequest(setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL), TimeRangeFilter.between(dayStart, now))
                )[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories }
                if (energy != null) { row.put("caloriesKcal", energy); anyReading = true } else row.put("caloriesKcal", JSONObject.NULL)

                val hrAvg = metric { client.aggregate(
                    AggregateRequest(setOf(HeartRateRecord.BPM_AVG), TimeRangeFilter.between(from24, now))
                )[HeartRateRecord.BPM_AVG] }
                val hrMin = metric { client.aggregate(
                    AggregateRequest(setOf(HeartRateRecord.BPM_MIN), TimeRangeFilter.between(from24, now))
                )[HeartRateRecord.BPM_MIN] }
                val hrMax = metric { client.aggregate(
                    AggregateRequest(setOf(HeartRateRecord.BPM_MAX), TimeRangeFilter.between(from24, now))
                )[HeartRateRecord.BPM_MAX] }
                if (hrAvg != null) { row.put("heartAvg", hrAvg); anyReading = true } else row.put("heartAvg", JSONObject.NULL)
                row.put("heartMin", hrMin ?: JSONObject.NULL)
                row.put("heartMax", hrMax ?: JSONObject.NULL)

                val sleepMinutes = metric {
                    val sessions = client.readRecords(
                        ReadRecordsRequest(SleepSessionRecord::class, timeRangeFilter = TimeRangeFilter.between(from24, now))
                    ).records
                    if (sessions.isEmpty()) null else sessions.sumOf {
                        java.time.Duration.between(it.startTime, it.endTime).toMinutes()
                    }
                }
                if (sleepMinutes != null) { row.put("sleepMinutes", sleepMinutes); anyReading = true } else row.put("sleepMinutes", JSONObject.NULL)

                val workouts = metric {
                    client.readRecords(
                        ReadRecordsRequest(ExerciseSessionRecord::class, timeRangeFilter = TimeRangeFilter.between(from24, now))
                    ).records
                }
                if (workouts != null) {
                    val titles = JSONArray()
                    workouts.take(5).forEach { s -> titles.put(s.title ?: s.exerciseType.toString()) }
                    row.put("workouts", workouts.size)
                    row.put("workoutNames", titles)
                    if (workouts.isNotEmpty()) anyReading = true
                } else {
                    row.put("workouts", JSONObject.NULL)
                    row.put("workoutNames", JSONArray())
                }

                rows.put(row)
                out.put("ok", true)
                out.put("any", anyReading)
                out.put("days", rows)
                out.put("at", Instant.now().toString())
            } catch (t: Throwable) {
                out.put("ok", false)
                out.put("error", t.toString())
            }
            cb.done(out.toString())
        }
    }

    /** One metric, and null rather than an exception when the person has not allowed that type. */
    private inline fun <T> metric(block: () -> T?): T? = try {
        block()
    } catch (t: Throwable) {
        null
    }
}
