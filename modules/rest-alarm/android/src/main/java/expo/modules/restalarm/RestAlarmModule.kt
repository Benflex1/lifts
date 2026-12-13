package expo.modules.restalarm

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.interfaces.permissions.PermissionsResponseListener
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine

class RestAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("RestAlarm")

    Function("canScheduleExactAlarms") {
      RestAlarm.canScheduleExactAlarms(context)
    }

    Function("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@Function false
      val packageUri = Uri.parse("package:${context.packageName}")
      val launcher = appContext.currentActivity ?: context
      try {
        launcher.startActivity(
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, packageUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      } catch (_: ActivityNotFoundException) {
        launcher.startActivity(
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
      true
    }

    AsyncFunction("schedule") { endsAtMillis: Double, sound: Boolean ->
      RestAlarm.schedule(context, endsAtMillis.toLong(), sound)
    }

    AsyncFunction("cancel") {
      RestAlarm.cancel(context)
    }

    Function("canPostNotifications") {
      WorkoutReminder.canPostNotifications(context)
    }

    AsyncFunction("requestPostNotifications") Coroutine { ->
      requestPostNotifications()
    }

    AsyncFunction("scheduleReminders") { timesMs: List<Double>, title: String, body: String ->
      WorkoutReminder.schedule(context, timesMs.map { it.toLong() }, title, body)
    }

    AsyncFunction("cancelReminders") {
      WorkoutReminder.cancel(context)
    }
  }

  // Android 13+ asks with the system dialog; below that there is nothing to ask and the answer is
  // whether notifications are switched on for the app. Without an activity there is nothing to
  // show the dialog from, so the answer is no.
  private suspend fun requestPostNotifications(): Boolean {
    if (WorkoutReminder.canPostNotifications(context)) return true
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return false
    val permissions = appContext.permissions ?: return false
    if (appContext.currentActivity == null) return false
    return suspendCoroutine { continuation ->
      permissions.askForPermissions(
        PermissionsResponseListener { result ->
          val granted = result[Manifest.permission.POST_NOTIFICATIONS]?.status == PermissionsStatus.GRANTED
          continuation.resume(granted)
        },
        Manifest.permission.POST_NOTIFICATIONS
      )
    }
  }
}
