package expo.modules.restalarm

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import java.time.Instant
import java.time.ZoneId

// Workout reminders: one alarm per upcoming reminder, one notification when it fires. The alarm is exact
// (setExactAndAllowWhileIdle) when the system already allows exact alarms, which it always does below
// Android 12; otherwise it is inexact (setAndAllowWhileIdle) and may come late. The reminder path never asks
// for the exact-alarm permission. The armed times, title and body are kept in SharedPreferences so
// BootReceiver can arm them again after a reboot. Request codes and the notification id stay clear of the
// rest alarm's (7301, and the legacy notification ids 7301 and 7302), and cancel() only touches this
// object's own alarms and notification.
object WorkoutReminder {
  const val EXTRA_TRIGGER_AT = "expo.modules.restalarm.REMINDER_TRIGGER_AT"
  private const val ACTION_REMINDER = "expo.modules.restalarm.WORKOUT_REMINDER"
  private const val CHANNEL_ID = "workout_reminders"
  // Notification id 7390 (one fixed id, so a newer reminder replaces the older one in the shade),
  // 7391 for the tap-to-open intent, 7400 until 7463 for the alarms.
  private const val NOTIFICATION_ID = 7390
  private const val OPEN_REQUEST_CODE = 7391
  private const val ALARM_REQUEST_CODE_BASE = 7400
  private const val MAX_REMINDERS = 64
  private const val PREFS = "workout_reminders"
  private const val KEY_TIMES = "times"
  private const val KEY_TITLE = "title"
  private const val KEY_BODY = "body"
  // Guards the stored set: onFired() runs on the main thread, the others on the module's queue or at boot.
  private val lock = Any()

  fun canPostNotifications(context: Context): Boolean =
    context.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() ?: false

  /**
   * Replaces the stored reminders with [timesMillis] (past times and duplicates dropped, at most
   * [MAX_REMINDERS]) and arms them. A reminder still shown is removed: every sync comes from the person
   * using the app. Returns true when every one was armed.
   */
  fun schedule(context: Context, timesMillis: List<Long>, title: String, body: String): Boolean = synchronized(lock) {
    context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
    cancelAlarms(context)
    val now = System.currentTimeMillis()
    val times = timesMillis.filter { it > now }.distinct().sorted().take(MAX_REMINDERS)
    store(context, times, title, body)
    arm(context, times)
  }

  /** Disarms every reminder, forgets the stored set and removes a reminder notification still shown. */
  fun cancel(context: Context) {
    synchronized(lock) {
      cancelAlarms(context)
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
      context.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID)
    }
  }

  /** Runs after a reboot: drops the reminders that have passed and arms the rest again. */
  fun rearm(context: Context) {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val now = System.currentTimeMillis()
      val times = storedTimes(context).filter { it > now }
      store(context, times, prefs.getString(KEY_TITLE, "") ?: "", prefs.getString(KEY_BODY, "") ?: "")
      arm(context, times)
    }
  }

  /**
   * Runs from the alarm receiver: forgets the reminders that have passed and posts the notification. A
   * reminder that fires late the same day is still shown; one that fires after its day has ended is dropped.
   */
  fun onFired(context: Context, triggerAtMillis: Long) {
    // The lock covers only the stored set; the notification is posted outside it.
    val message = synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val now = System.currentTimeMillis()
      val remaining = storedTimes(context).filter { it > now }
      prefs.edit().putString(KEY_TIMES, remaining.joinToString(",")).apply()
      val title = prefs.getString(KEY_TITLE, null)
      if (!sameLocalDay(triggerAtMillis, now) || title == null) null
      else Pair(title, prefs.getString(KEY_BODY, "") ?: "")
    } ?: return
    post(context, message.first, message.second)
  }

  private fun post(context: Context, title: String, body: String) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    manager.createNotificationChannel(
      NotificationChannel(
        CHANNEL_ID,
        context.getString(R.string.workout_reminders_channel_name),
        NotificationManager.IMPORTANCE_DEFAULT
      )
    )
    val builder = Notification.Builder(context, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(title)
      .setContentText(body)
      .setCategory(Notification.CATEGORY_REMINDER)
      .setAutoCancel(true)
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
    if (launch != null) {
      builder.setContentIntent(
        PendingIntent.getActivity(
          context,
          OPEN_REQUEST_CODE,
          launch,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      )
    }
    manager.notify(NOTIFICATION_ID, builder.build())
  }

  /** Whether both instants fall on the same calendar day in the phone's current time zone. */
  private fun sameLocalDay(firstMillis: Long, secondMillis: Long): Boolean {
    val zone = ZoneId.systemDefault()
    return Instant.ofEpochMilli(firstMillis).atZone(zone).toLocalDate() ==
      Instant.ofEpochMilli(secondMillis).atZone(zone).toLocalDate()
  }

  private fun arm(context: Context, times: List<Long>): Boolean {
    val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return false
    // Checked once per sync; the permission is never requested from here.
    val exactAllowed = RestAlarm.canScheduleExactAlarms(context)
    times.forEachIndexed { index, time ->
      val operation = alarmIntent(context, index, time)
      var armed = false
      if (exactAllowed) {
        try {
          alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, operation)
          armed = true
        } catch (_: SecurityException) {
          // Revoked between the check and the call: arm it inexactly instead.
        }
      }
      if (!armed) alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, time, operation)
    }
    return true
  }

  // Looks every request code up without creating one, so nothing is left armed whatever the stored set says.
  private fun cancelAlarms(context: Context) {
    val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return
    for (index in 0 until MAX_REMINDERS) {
      val existing = PendingIntent.getBroadcast(
        context,
        ALARM_REQUEST_CODE_BASE + index,
        reminderIntent(context, null),
        PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
      ) ?: continue
      alarmManager.cancel(existing)
      existing.cancel()
    }
  }

  private fun store(context: Context, times: List<Long>, title: String, body: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_TIMES, times.joinToString(","))
      .putString(KEY_TITLE, title)
      .putString(KEY_BODY, body)
      .apply()
  }

  private fun storedTimes(context: Context): List<Long> =
    (context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_TIMES, "") ?: "")
      .split(",")
      .mapNotNull { it.toLongOrNull() }

  // Extras are not part of PendingIntent identity, so cancelAlarms() finds the alarm without them.
  private fun reminderIntent(context: Context, triggerAtMillis: Long?): Intent {
    val intent = Intent(context, ReminderReceiver::class.java).setAction(ACTION_REMINDER)
    triggerAtMillis?.let { intent.putExtra(EXTRA_TRIGGER_AT, it) }
    return intent
  }

  private fun alarmIntent(context: Context, index: Int, triggerAtMillis: Long): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      ALARM_REQUEST_CODE_BASE + index,
      reminderIntent(context, triggerAtMillis),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
}
