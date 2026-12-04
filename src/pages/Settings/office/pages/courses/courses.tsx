import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiPlus } from "react-icons/fi";
import { catalogApi, toCourse } from "../../../../../api";
import { RightDrawer } from "../../../../../components/RightDrawer";
import { useData } from "../../../../../Context/DataContext";
import { BTN_GHOST, BTN_PRIMARY, fmtUZS } from "../../../../Finance/lib";
import { Field, LoadState, SelectInput, TextInput } from "../../../../Finance/ui";

const lessonDurations = ["45 minutes", "60 minutes", "90 minutes", "120 minutes", "150 minutes"];

const cardColors = [
  "#f46b8a", "#8bc34a", "#80cbc4", "#3b5bdb",
  "#f48fb1", "#ff8a65", "#ce93d8", "#90caf9",
  "#a5d6a7", "#ffcc80", "#ef9a9a", "#80deea",
];

export const BookIllustration = () => (
  <svg viewBox="0 0 160 100" width="100%" height="100%" style={{ position: "absolute", bottom: 0, left: 0, opacity: 0.55, transform: "translateY(24%)" }}>
    <rect x="28" y="55" width="52" height="10" rx="2" fill="#fff" opacity="0.9" />
    <rect x="30" y="46" width="48" height="10" rx="2" fill="#e91e63" opacity="0.85" />
    <rect x="26" y="38" width="54" height="10" rx="2" fill="#fff" opacity="0.9" />
    <rect x="32" y="30" width="44" height="9" rx="2" fill="#2f49b5" opacity="0.85" />
    <rect x="70" y="20" width="7" height="50" rx="2" fill="#ffb300" opacity="0.9" transform="rotate(-10 74 45)" />
    <polygon points="70,68 77,68 73.5,78" fill="#ff7043" opacity="0.9" transform="rotate(-10 74 45)" />
    <ellipse cx="105" cy="55" rx="18" ry="28" fill="#fff" opacity="0.15" transform="rotate(-15 105 55)" />
    <ellipse cx="118" cy="48" rx="14" ry="22" fill="#fff" opacity="0.12" transform="rotate(10 118 48)" />
    <rect x="18" y="60" width="38" height="28" rx="3" fill="#ffb300" opacity="0.85" />
    <rect x="18" y="55" width="20" height="8" rx="2" fill="#ffa000" opacity="0.85" />
  </svg>
);

interface NewItemForm {
  name: string;
  codeCourse: string;
  lessonDuration: string;
  courseDuration: string;
  price: string;
  description: string;
}

const defaultForm: NewItemForm = {
  name: "",
  codeCourse: "",
  lessonDuration: "90 minutes",
  courseDuration: "",
  price: "",
  description: "",
};

type Errors = Partial<Record<"name" | "price" | "courseDuration", string>>;

export const Courses = () => {
  const navigate = useNavigate();
  const { courses: apiCourses, mutate, loading, loadError, refresh } = useData();
  const courses = apiCourses.map(toCourse);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<NewItemForm>(defaultForm);
  const [errors, setErrors] = useState<Errors>({});

  const set = <K extends keyof NewItemForm>(k: K, v: NewItemForm[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const openDrawer = () => {
    setForm(defaultForm);
    setErrors({});
    setDrawerOpen(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const next: Errors = {};
    const name = form.name.trim();
    if (!name) next.name = "Required";
    else if (courses.some((c) => c.name.toLowerCase() === name.toLowerCase())) next.name = "A course with this name already exists";
    if (form.price.trim() !== "" && !(Number(form.price) >= 0)) next.price = "Enter a valid price";
    if (form.courseDuration.trim() !== "" && !(Number(form.courseDuration) >= 1)) next.courseDuration = "At least 1 month";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const ok = await mutate(
      () =>
        catalogApi.createCourse({
          name,
          code: form.codeCourse.trim() || undefined,
          price: Math.round(Number(form.price)) || 0,
          color: cardColors[courses.length % cardColors.length],
          lessonDuration: form.lessonDuration,
          courseDuration: Math.round(Number(form.courseDuration)) || 6,
          description: form.description.trim(),
        }),
      "Kurs qo'shildi",
    );
    setSaving(false);
    if (ok) setDrawerOpen(false);
  };

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-5 border-b border-line">
        <h1 className="text-xl sm:text-2xl font-normal text-ink">Courses</h1>
        <button type="button" onClick={openDrawer} className={BTN_PRIMARY + " !rounded-full !px-6 !py-2 !text-[13px] uppercase tracking-wider"}>
          <FiPlus size={15} /> <span>Add New</span>
        </button>
      </div>

      <LoadState loading={loading} error={loadError} onRetry={() => void refresh()} hasData={courses.length > 0} />

      {courses.length === 0 && !loading && !loadError && (
        <p className="py-10 text-center text-sm text-muted">No courses yet</p>
      )}

      {/* Course grid */}
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(230px, 100%), 1fr))" }}>
        {courses.map((course) => (
          <button
            key={course.id}
            type="button"
            onClick={() => navigate(`/courses/${course.id}`)}
            className="text-left rounded-xl overflow-hidden bg-surface border border-line shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--primary)]"
          >
            <div className="relative overflow-hidden h-36 sm:h-44" style={{ background: course.color }}>
              <span className="relative z-10 block p-4 text-lg font-bold text-white" style={{ textShadow: "0 1px 3px rgba(0,0,0,0.2)" }}>
                {course.name}
              </span>
              <BookIllustration />
            </div>
            <div className="p-4">
              <p className="text-[15px] font-medium text-ink mb-1">{course.name}</p>
              <p className="text-[13px] text-muted">{fmtUZS(course.price)}</p>
            </div>
          </button>
        ))}
      </div>

      {/* Add New Drawer */}
      <RightDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Add New Item" width={400}>
        <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
          <Field label="Name" required error={errors.name}>
            <TextInput value={form.name} onChange={(v) => set("name", v)} invalid={!!errors.name} />
          </Field>
          <Field label="Code Course">
            <TextInput value={form.codeCourse} onChange={(v) => set("codeCourse", v)} />
          </Field>
          <Field label="Lesson duration">
            <SelectInput value={form.lessonDuration} onChange={(v) => set("lessonDuration", v || "90 minutes")} options={lessonDurations} noEmpty />
          </Field>
          <Field label="Course duration (month)" error={errors.courseDuration}>
            <TextInput type="number" min="1" value={form.courseDuration} onChange={(v) => set("courseDuration", v)} placeholder="6" invalid={!!errors.courseDuration} />
          </Field>
          <Field label="Price" error={errors.price}>
            <TextInput type="number" min="0" value={form.price} onChange={(v) => set("price", v)} placeholder="0" invalid={!!errors.price} />
          </Field>
          <Field label="Description">
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="w-full border border-line rounded-md px-2.5 py-2 text-xs text-body bg-surface focus:outline-none focus:border-[color:var(--primary)]"
            />
          </Field>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={saving} className={BTN_PRIMARY + " !rounded-full !px-8 !py-2.5 !text-sm"}>Save</button>
            <button type="button" onClick={() => setDrawerOpen(false)} className={BTN_GHOST + " !rounded-full !py-2.5 !text-sm"}>Cancel</button>
          </div>
        </form>
      </RightDrawer>
    </div>
  );
};
