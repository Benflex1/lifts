// Android workout reminders: the local rest-alarm module schedules them (see workoutRemindersAndroid.ts).
import RestAlarm from '../../modules/rest-alarm';
import { createAndroidWorkoutReminders } from './workoutRemindersAndroid';

export const { workoutRemindersSupported, syncWorkoutReminders } =
  createAndroidWorkoutReminders(RestAlarm);
