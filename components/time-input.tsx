"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

interface TimeInputProps {
  value: string;
  onChange: (value: string) => void;
}

function digitsOnly(raw: string) {
  return raw.replace(/\D/g, "").slice(0, 4);
}

function withColon(digits: string) {
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toValidTime(digits: string) {
  if (!digits) {
    return "00:00";
  }
  if (digits.length <= 2) {
    return `${pad(Math.min(23, Number(digits)))}:00`;
  }
  if (digits.length === 3) {
    return `${pad(Math.min(23, Number(digits.slice(0, 1))))}:${pad(Math.min(59, Number(digits.slice(1))))}`;
  }
  return `${pad(Math.min(23, Number(digits.slice(0, 2))))}:${pad(Math.min(59, Number(digits.slice(2, 4))))}`;
}

export function TimeInput({ value, onChange }: TimeInputProps) {
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      placeholder="14:30"
      aria-label="Giờ (24h)"
      maxLength={5}
      className="w-24 tabular-nums"
      value={text}
      onChange={(event) => {
        const digits = digitsOnly(event.target.value);
        const next = withColon(digits);
        setText(next);
        if (digits.length === 4) {
          const valid = toValidTime(digits);
          setText(valid);
          onChange(valid);
        }
      }}
      onBlur={() => {
        const digits = digitsOnly(text);
        if (!digits) {
          setText(value);
          return;
        }
        const valid = toValidTime(digits);
        setText(valid);
        if (valid !== value) {
          onChange(valid);
        }
      }}
    />
  );
}

export function formatTime24(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function applyDatePart(current: Date, nextDate: Date) {
  const next = new Date(current);
  next.setFullYear(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate());
  return next;
}

export function applyTimePart(current: Date, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(current);
  next.setHours(
    Number.isFinite(hours) ? hours : 0,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0,
  );
  return next;
}
