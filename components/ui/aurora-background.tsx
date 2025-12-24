"use client";
import { cn } from "@/lib/utils";
import React from "react";

type AuroraBackgroundProps = {
  showRadialGradient?: boolean;
} & Omit<React.ComponentProps<"div">, "children">;

export const AuroraBackground = ({
  className,
  showRadialGradient = true,
  ...props
}: AuroraBackgroundProps) => {
  return (
    <div
      className={cn(
        "fixed inset-0 z-0 transition-bg",
        className
      )}
      {...props}
    >
      <div className="absolute inset-0 overflow-hidden">
        <div
          className={cn(
            "aurora-background-effect",
            showRadialGradient && "aurora-background-radial-gradient"
          )}
        ></div>
      </div>
    </div>
  );
};