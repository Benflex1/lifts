package expo.modules.restalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val triggerAt = intent.getLongExtra(WorkoutReminder.EXTRA_TRIGGER_AT, -1L)
    if (triggerAt <= 0L) return
    WorkoutReminder.onFired(context.applicationContext, triggerAt)
  }
}
