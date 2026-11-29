package com.ivory37.controllaboral;

import java.util.Calendar;
import java.util.Locale;
import java.util.Set;

final class ReminderDays {
    private ReminderDays() { }

    static String dateKey(Calendar day) {
        return String.format(Locale.ROOT, "%04d-%02d-%02d",
            day.get(Calendar.YEAR), day.get(Calendar.MONTH) + 1, day.get(Calendar.DAY_OF_MONTH));
    }

    static boolean allowsReminders(Calendar day, Set<String> holidays) {
        int weekday = day.get(Calendar.DAY_OF_WEEK);
        return weekday != Calendar.SATURDAY && weekday != Calendar.SUNDAY && !holidays.contains(dateKey(day));
    }

    static Calendar nextAlarm(Calendar now, int minute, Set<String> holidays) {
        Calendar next = (Calendar) now.clone();
        while (true) {
            next.set(Calendar.HOUR_OF_DAY, minute / 60);
            next.set(Calendar.MINUTE, minute % 60);
            next.set(Calendar.SECOND, 0);
            next.set(Calendar.MILLISECOND, 0);
            if (next.after(now) && allowsReminders(next, holidays)) return next;
            next.add(Calendar.DATE, 1);
        }
    }
}
