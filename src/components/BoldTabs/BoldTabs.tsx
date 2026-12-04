import { useEffect, useState } from "react";
import { Button, Stack, useTheme } from "@mui/material";
import { Props } from "./types";

export const BoldTabs = ({
  tabs,
  defaultTabIndex,
  contentClassName = "",
  tabsClassName = "",
  tabClassName = "",
}: Props) => {
  const [activeTabIdx, setActiveTabIdx] = useState(defaultTabIndex ?? 0);
  const theme = useTheme();

  // Faqat tashqaridan berilgan boshlang'ich tab o'zgarganda sinxronlaymiz. `tabs` massivi har renderda yangi
  // bo'lgani uchun uni dependency qilsak, foydalanuvchi tanlagan tab har renderda qaytib ketardi.
  useEffect(() => {
    if (defaultTabIndex !== undefined) {
      setActiveTabIdx(defaultTabIndex);
    }
  }, [defaultTabIndex]);

  if (!tabs?.length) {
    return null;
  }

  // tabs soni kamaysa ham indeks chegarada qoladi
  const activeIdx = Math.min(activeTabIdx, tabs.length - 1);
  const primary = theme.palette.primary.main;

  return (
    <div className="w-full h-full">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 mb-[30px] ${tabsClassName}`}
      >
        <div className="min-w-0 max-w-full overflow-x-auto no-scrollbar">
          <Stack
            direction="row"
            role="tablist"
            sx={{
              border: "1px solid",
              borderColor: primary,
              borderRadius: "4px",
              overflow: "hidden",
            }}
            className={`flex w-max ${tabClassName}`}
          >
            {tabs.map((tab, index) => {
              const selected = activeIdx === index;
              return (
                <Button
                  key={tab.value ?? index}
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTabIdx(index)}
                  variant="contained"
                  sx={{
                    textTransform: "none",
                    fontSize: "0.875rem",
                    fontWeight: "bold",
                    lineHeight: "1.5rem",
                    padding: "10px 16px",
                    minHeight: 44,
                    minWidth: "auto",
                    whiteSpace: "nowrap",
                    color: selected ? "#fff" : primary,
                    borderColor: primary,
                    borderRight: tabs.length - 1 === index ? "none" : "1px solid",
                    borderRadius: "0px",
                    backgroundColor: selected ? primary : "var(--surface)",
                    boxShadow: "none",
                    "&:hover": {
                      backgroundColor: selected ? primary : "var(--primary-tint)",
                      boxShadow: "none",
                    },
                  }}
                >
                  {tab.label}
                </Button>
              );
            })}
          </Stack>
        </div>
        {tabs[activeIdx]?.leftSideContent && (
          <>{tabs[activeIdx].leftSideContent}</>
        )}
      </div>
      {tabs[activeIdx]?.children && (
        <div role="tabpanel" className={`mt-7 ${contentClassName}`}>
          {tabs[activeIdx].children}
        </div>
      )}
    </div>
  );
};
