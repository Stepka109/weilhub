import { PageHeader, PillTabs } from "@/components/ui/misc";
import {
  GroupSwitch,
  WeekNav,
  groupQuery,
} from "@/components/timetable/week-nav";
import { TimetableLegend } from "@/components/timetable/timetable-grid";
import { requireStaff } from "@/lib/auth";
import {
  getLessonNotes,
  getTimetableCatalog,
  getTimetableMarks,
  getTimetableVariants,
  getTimetableWeek,
} from "@/lib/data/timetable";
import { getAdminMaterials } from "@/lib/data/admin";
import { formatDate, schoolWeek, shiftDate, todayIso } from "@/lib/dates";
import { cycleWeekFor, parseGroupView } from "@/lib/timetable";
import { TimetableEditor } from "./timetable-editor";
import { CatalogManager } from "./catalog-manager";
import { PeriodForm } from "./period-form";

export const metadata = { title: "Rozvrh" };

const SECTIONS = [
  { key: "rozvrh", label: "Rozvrh" },
  { key: "predmety", label: "Předměty a učitelé" },
  { key: "obdobi", label: "Období zobrazení" },
] as const;

export default async function AdminTimetablePage({
  searchParams,
}: PageProps<"/admin/rozvrh">) {
  const [sp, user] = await Promise.all([searchParams, requireStaff()]);
  const section = SECTIONS.find((s) => s.key === sp.sekce)?.key ?? "rozvrh";
  const allLessons = sp.vse === "1";
  const view = parseGroupView(sp.skupina) ?? "both";
  const groupParam = `&skupina=${groupQuery(view)}`;
  const today = todayIso();
  const thisWeek = schoolWeek(today);
  const defaultMonday =
    today > thisWeek[4] ? shiftDate(thisWeek[0], 7) : thisWeek[0];
  const monday =
    typeof sp.tyden === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.tyden)
      ? schoolWeek(sp.tyden)[0]
      : defaultMonday;

  const [{ week, settings }, catalog, notes, materials, marks, variants] =
    await Promise.all([
      getTimetableWeek(monday, { allLessons, group: view }),
      getTimetableCatalog(),
      getLessonNotes(monday),
      getAdminMaterials(400),
      getTimetableMarks(monday),
      getTimetableVariants(monday),
    ]);

  return (
    <>
      <PageHeader
        title="Rozvrh"
        description={`Týdny ${settings.cycle.join(" → ")}`}
      />
      <PillTabs
        label="Sekce rozvrhu"
        className="mb-6"
        items={SECTIONS.map((s) => ({
          href: `/admin/rozvrh${s.key === "rozvrh" ? "" : `?sekce=${s.key}`}`,
          label: s.label,
          active: section === s.key,
        }))}
      />

      {section === "rozvrh" && (
        <>
          <GroupSwitch
            view={view}
            hrefFor={(q) =>
              `/admin/rozvrh?tyden=${week.monday}&skupina=${q}${allLessons ? "&vse=1" : ""}`
            }
          />
          <WeekNav
            basePath="/admin/rozvrh"
            monday={week.monday}
            label={`${formatDate(week.monday, "d. M.")} – ${formatDate(week.days[4].date, "d. M. yyyy")}`}
            cycleWeek={week.cycleWeek}
            isCurrent={week.monday === defaultMonday}
            extraQuery={`${groupParam}${allLessons ? "&vse=1" : ""}`}
          />
          <TimetableEditor
            week={week}
            marks={marks}
            canAdd={user.profile.role === "admin"}
            variants={variants}
            catalog={catalog}
            allLessons={allLessons}
            groupParam={groupParam}
            notes={notes}
            materials={materials
              .filter((m) => m.status !== "archived")
              .map((m) => ({
                id: m.id,
                title: m.title,
                subject: m.subject?.name ?? "",
                abbr: m.subject?.abbreviation ?? "",
                draft: m.status === "draft",
              }))}
          />
          <div className="mt-5">
            <TimetableLegend />
          </div>
        </>
      )}

      {section === "predmety" && (
        <CatalogManager
          subjects={catalog.subjects}
          teachers={catalog.teachers}
        />
      )}

      {section === "obdobi" && (
        <PeriodForm
          canEdit={user.profile.role === "admin"}
          settings={settings}
          currentWeek={cycleWeekFor(defaultMonday, settings)}
        />
      )}
    </>
  );
}
