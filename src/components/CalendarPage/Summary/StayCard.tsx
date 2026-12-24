import React from 'react';
import { t } from '../../../intl';
import {
  differenceInCalendarDays,
  FormatIntl,
  Parse_EN_US
} from '../../../_lib/date_helper';
import Calendar from '../../icons/Calendar.svg';
import Image from '../../icons/Image.svg';
import { HouseType } from '../../../types';
import { PossibleValues } from '../formParts/form_types';
import { responsiveImage } from '../../../_lib/responsive_image';

const SHORT_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short'
};

interface Props {
  house: HouseType;
  values: PossibleValues;
  /** Reopens the calendar; the link is left out when not provided. */
  onChangeDates?: () => void;
}

/** The accommodation and the chosen stay at the top of the summary column. */
function StayCard({ house, values, onChangeDates }: Props): JSX.Element {
  const image = responsiveImage(house.image_url, house.image_urls, '72px');
  const { arrivalDate, departureDate } = values;
  const arrival = Parse_EN_US(arrivalDate.date);
  const departure = Parse_EN_US(departureDate.date);
  const nights = differenceInCalendarDays(departure, arrival);
  // Dates picked on the campground map carry no times; the price has them too.
  const arrivalTime =
    arrivalDate.arrival_time_from && arrivalDate.arrival_time_to
      ? `${arrivalDate.arrival_time_from} - ${arrivalDate.arrival_time_to}`
      : house.booking_price?.arrival_time;
  const departureTime =
    departureDate.departure_time || house.booking_price?.departure_time;
  const times = [
    arrivalTime ? `${t(`${house.house_type}.arrival`)} ${arrivalTime}` : null,
    departureTime
      ? `${t(`${house.house_type}.departure`)} ${departureTime}`
      : null
  ].filter((time): time is string => time !== null);

  return (
    <div className="house-details bu-stay-card">
      <h2 className="bu-visually-hidden">{t('booking_details')}</h2>
      <div className="bu-stay-card-house">
        {image ? (
          <img
            src={image.src}
            srcSet={image.srcset}
            sizes={image.sizes}
            decoding="async"
            alt=""
            className="bu-stay-card-image"
          />
        ) : (
          <div className="bu-stay-card-image bu-stay-card-placeholder">
            <Image />
          </div>
        )}
        <div className="bu-stay-card-name">{house.name}</div>
      </div>
      <div className="bu-stay-card-dates">
        <div className="bu-stay-card-row">
          <span className="bu-stay-card-range">
            <Calendar />
            {FormatIntl(arrival, SHORT_DATE_FORMAT)} →{' '}
            {FormatIntl(departure, SHORT_DATE_FORMAT)}
          </span>
          {onChangeDates && (
            <button
              type="button"
              className="bu-link-button"
              onClick={onChangeDates}
            >
              {t('change_dates')}
            </button>
          )}
        </div>
        <div className="bu-stay-card-meta">
          <span>{t('nights', { count: nights })}</span>
          <span>
            {values.persons} {t('persons')}
          </span>
        </div>
        {times.length > 0 && (
          <div className="bu-stay-card-meta">
            {times.map((time) => (
              <span key={time}>{time}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default StayCard;
