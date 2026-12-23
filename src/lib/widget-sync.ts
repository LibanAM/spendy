// Sends the latest numbers to the home screen widget. The widget can't read
// the app's data itself, so it only changes when the app hands it new props.

import type { ISODate } from '@shared/week';

import SpendyWidget from '@/widgets/spendy-widget';

import { widgetTimeline, type WidgetProps } from './widget-data';

export function pushToWidget(props: WidgetProps, today: ISODate, now: Date = new Date()): void {
  try {
    SpendyWidget.updateTimeline(widgetTimeline(props, today, now));
  } catch {
    // A build without the widget (or the web preview) has nothing to update.
  }
}
