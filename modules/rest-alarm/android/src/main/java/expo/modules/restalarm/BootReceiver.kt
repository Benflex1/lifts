package expo.modules.restalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Alarms do not survive a reboot, so the stored workout reminders are armed again.
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
    WorkoutReminder.rearm(context.applicationContext)
  }
}
