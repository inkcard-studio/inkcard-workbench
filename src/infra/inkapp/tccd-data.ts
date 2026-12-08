/*
 * TCCD v1 binary calendar database (1901-2100, 1,840 bytes, Hong Kong Observatory).
 * Embedded as base64 so InkApp builders can pack it directly as an INKAPP_ASSET_RAW_DATA asset.
 */

const TCCD_CALENDAR_BIN_BASE64 =
  "VENDRAEAbQfIAGsJBBMDEgQTBBMEFAQUBhYGFgYWBxYGFQYVIHU6UOokpWQRsGQ0sKkcZFUJoFYukLUYInUDIHUoVrITULI4sKQg" +
  "tUoL0CowsFYakrYEkNoqJ9kXIOk8UNIk1aQPYKU0YCseVFsHQG0ukOoYIukFIOkoZtISsFI2cKUgZSsLoLUwQG0ck+wGkHQqN2kV" +
  "MKk6sFIktqUM0KoyoFYeVLUJQLoukLQYMqkDUKko11IRYFM20KogpVoNIFswUNoao9QHoNQsWKkUcKk4YFUkVqsOUK0yIG0eVOoI" +
  "UOouoGQYc8kAsKkmp1UToFY2kLYgJXUNILUyULIatGQFsKQquEoV0Co40FYilrYOkNo0INkeVNIJUNIu2qQZYKU8YCsmVlsQUG02" +
  "kOogJekNIOkyYNIcY6UEcKUoaE0VoDU6UG0ilWwPkHQ0MGketFIHsFIssKUWolUDoFYmV7URQLo4kLQiNakLUKkw0FIa1KoEUKso" +
  "qVoVIF06UNokptQPoNQ0UMke5FIJYFUsUKsWIlsDIG0oVuoQUHI2sGQgdckKsMouoFUaY60EkLYqK3UVILU6ULIktqQPsKQysEoc" +
  "tVUG0FosoLYWIrUDINkoV9ITUNI2UKUg1UoLYEswUFsYo9oEkOwqKOkXIOk6YNIkZqUOcKUyYFUcVG0GUHUskHQYM+kAMGkmt1IR" +
  "sFI2sKUepVULoFYwULYapHQFoLQqWKkVUKk60FIi1qoMUKsyoFoeVLoGUNosoNQYU8kDYMkm55QRYFU2UKsgJVsLIG0wUOoapOQG" +
  "sGgoeMkSsEo4sFUiZq0MoLYyIHUeVHIJULQssKgWskkBsEomWpqqpqpqaqq6qqqqqq+7uquqq1qmZaZaWpqqpqpqaqqqqqqqqq+7" +
  "uquqq1qmZaZaWpqqpqpqaqqqqqqqqq+7uquqq1qmZaZaVpqqpqpqWpqqqqqqqq66qquqqlqmZZZWVpqmpqZaWpqqqqpqqq66qquq" +
  "qlqmZZZWVlqmpqZaWpqqqqpqaqq6qquqqlqmZZZWVlqmpqZaWpqqpqpqaqq6qqqqqlpmZVZVVlqmZaZaWpqqpqpqaqq6qqqqqlpm" +
  "ZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlpmZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlpmZVZVVlqmZaZaWpqqpqpqaqqqqqqqqlplZVZV" +
  "VlqmZZZWVpqqpqZqWpqqqqqqqlllVVZVVVqmZZZWVlqmpqZqWpqqqqqqqlllVVZVVVqmZZZWVlqmpqZaWpqqpqpqqlVlVVZVVVqm" +
  "ZZZWVlqmZaZaWpqqpqpqalVlVVVVVVpmZVZVVlqmZaZaWpqqpqpqalVlVVVVVVpmZVZVVlqmZaZaWpqqpqpqalVVVVVVVVpmZVZV" +
  "VlqmZaZaWpqqpqpqalVVVVVVVVplZVZVVlqmZaZaWpqqpqZqakVVVVVVVVplVVZVVlqmZZZaWpqmpqZqakVVVVVVVVplVVZVVlqm" +
  "ZZZWVlqmpqZqWkVVUVVVVVllVVZVVVqmZZZWVlqmpaZaWkVVUVUVVVVlVVVVVVpmZZZWVlqmZaZaWkVVUVUVFVVlVVVVVVpmZVZV" +
  "VlqmZaZaWkVVUVUVFVVVVVVVVVpmZVZVVlqmZaZaWkVVUVUVFVVVVVVVVVpmZVZVVlqmZaZaWkVVUVUVFVVVVVVVVVplVVZVVlqm" +
  "ZaZaWkVVUVEVFUVVVVVVVVplVVZVVlqmZZZaWkVRUVEVFUVVUVVVVVplVVZVVlqmZZZWVgVRUVEVBUVVUVVVVVllVVZVVVpmZZZW" +
  "VgVREFEVBUVVUVUVVVVlVVVVVVpmZZZWVgVREFEFBUVVUVUVFVVVVVVVVVpmZVZVVgVREFEFBUVVUVUVFVVVVVVVVVpmZVZVVgVR" +
  "EFEFBUVVUVUVFVVVVVVVVVplVVZVVgVREFEFBUVVUVUVFVVVVVVVVVplVVZVVgVREFEFBUVRUVEVFUVVVVVVVVplVVZVVgVREEEF" +
  "BQVRUVEVFUVVUVVVVVplVVZVVgUREEEBAQVREFEVBUVVUVVVVVVlVVVVVQUREEEBAQVREFEVBUVVUVVVVVVVVVVVVQUREEEBAQVR" +
  "EFEFBUVVUVUVVVVVVVVVVQUREAEAAQVREFEFBUVVUVUVFVVVVVVVVQUREAEAAQVREFEFBUVVUVUVFVVVVVVVVQUQAAEAAQVREFEF" +
  "BUVRUVEVFVVVVVVVVQUQAAEAAQVREEEFBUVRUVEVFUVVUVVVVQUQAAEAAQVREEEFBQVRUFEVFUVVUVVVVQUQAAEAAQUREEEBBQVR" +
  "EFEVBUVVUVVVVQAQAAAAAAUREEEBAQVREFEVBUVVUVVVVQAAAAAAAAUREEEBAQVREFEFBUVVUVUVVQAAAAAAAAUREAEAAQVREFEF" +
  "BUVVUVUVFQAAAAAAAAURAAEAAQVREFEFBUVVUVUVFVVVVVVVUS5jbQ==";

function decodeBase64(b64: string): Uint8Array {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export const TCCD_CALENDAR_BIN: Uint8Array = decodeBase64(TCCD_CALENDAR_BIN_BASE64);

export const TCCD_START_YEAR = 1901;
export const TCCD_END_YEAR = 2100;
export const TCCD_YEAR_COUNT = 200;
export const TCCD_HEADER_SIZE = 36;
export const TCCD_SOLAR_TERM_TABLE_OFFSET = TCCD_HEADER_SIZE + TCCD_YEAR_COUNT * 3; /* 636 */

export const HEAVENLY_STEM_LABELS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;

export const BRANCH_ZODIAC_YEAR_LABELS = [
  "子鼠年",
  "丑牛年",
  "寅虎年",
  "卯兔年",
  "辰龙年",
  "巳蛇年",
  "午马年",
  "未羊年",
  "申猴年",
  "酉鸡年",
  "戌狗年",
  "亥猪年",
] as const;

export const ZODIAC_YEAR_LABELS = [
  "鼠年",
  "牛年",
  "虎年",
  "兔年",
  "龙年",
  "蛇年",
  "马年",
  "羊年",
  "猴年",
  "鸡年",
  "狗年",
  "猪年",
] as const;

export const LUNAR_MONTH_LABELS = [
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "冬月",
  "腊月",
] as const;

export const LUNAR_DAY_LABELS = [
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
] as const;

export const SOLAR_TERM_LABELS = [
  "小寒",
  "大寒",
  "立春",
  "雨水",
  "惊蛰",
  "春分",
  "清明",
  "谷雨",
  "立夏",
  "小满",
  "芒种",
  "夏至",
  "小暑",
  "大暑",
  "立秋",
  "处暑",
  "白露",
  "秋分",
  "寒露",
  "霜降",
  "立冬",
  "小雪",
  "大雪",
  "冬至",
] as const;
