"use client";

import type { CSSProperties } from "react";
import type { IconType } from "react-icons";
import * as Md from "react-icons/md";
import * as Fa from "react-icons/fa";
import * as Hi from "react-icons/hi";

const mdIcons = Md as unknown as Record<string, IconType>;
const faIcons = Fa as unknown as Record<string, IconType>;
const hiIcons = Hi as unknown as Record<string, IconType>;

interface AppIconProps {
  name: string;
  className?: string;
  style?: CSSProperties;
}

export function AppIcon({ name, className, style }: AppIconProps) {
  const Icon =
    mdIcons[name] ?? faIcons[name] ?? hiIcons[name] ?? mdIcons.MdCategory;
  return <Icon className={className} style={style} />;
}
