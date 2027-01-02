"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ImagePlus, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { InterestPreferenceSelector, type InterestPreferenceValue } from "@/features/interests/interest-preference-selector";
import { saveStudentProfileDraft } from "@/features/profile/actions";
import type { StudentProfileData } from "@/features/profile/server/data";

type Props = { profile: StudentProfileData; completionPercentage: number };
const steps = ["Personal profile", "Academics & skills", "Social profiles", "Review & complete"];

function normalizeProfileUrl(value: string, platform: "linkedin" | "instagram" | "github") {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    const hosts = {
      linkedin: ["linkedin.com", "www.linkedin.com"],
      instagram: ["instagram.com", "www.instagram.com"],
      github: ["github.com", "www.github.com"],
    }[platform];
    if (url.protocol !== "https:" || !hosts.includes(url.hostname.toLowerCase()) || url.username || url.password
      || url.port || url.search || url.hash || /\s/.test(trimmed)) return "";
    const parts = url.pathname.split("/").filter(Boolean);
    const handle = platform === "linkedin"
      ? parts.length === 2 && parts[0].toLowerCase() === "in" ? parts[1] : ""
      : parts.length === 1 ? parts[0] : "";
    const valid = platform === "linkedin" ? /^[A-Za-z0-9][A-Za-z0-9-]{1,99}$/.test(handle)
      : platform === "instagram" ? /^[A-Za-z0-9._]{1,30}$/.test(handle)
        : /^[A-Za-z0-9-]{1,39}$/.test(handle);
    if (!valid || ["username", "yourname", "example", "placeholder", "your-user", "test", "null", "na", "n-a", "profile"].includes(handle.toLowerCase())) return "";
    const host = platform === "linkedin" ? "linkedin.com" : platform === "instagram" ? "instagram.com" : "github.com";
    const profilePath = platform === "linkedin" ? `/in/${handle}` : `/${handle}`;
    return `https://${host}${profilePath}${platform === "instagram" ? "/" : ""}`;
  } catch {
    return "";
  }
}

function normalizedPortfolio(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash && url.hostname.includes(".") ? url.toString().replace(/\/$/, "") : "";
  } catch { return ""; }
}

export function ProfileCompletionForm({ profile, completionPercentage }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [linkedin, setLinkedin] = useState(profile.social.linkedin);
  const [instagram, setInstagram] = useState(profile.social.instagram);
  const [github, setGithub] = useState(profile.social.github);
  const [portfolio, setPortfolio] = useState(profile.social.portfolio);
  const [achievements, setAchievements] = useState(profile.social.achievements.join("\n"));
  const [skillIds, setSkillIds] = useState(profile.skills.flatMap(({ id }) => id ? [id] : []));
  const [customSkills, setCustomSkills] = useState(profile.skills.flatMap(({ id, name: skillName }) => id ? [] : [skillName]));
  const [discoveryPreferences, setDiscoveryPreferences] = useState<InterestPreferenceValue>({
    interestIds: profile.interests.filter(({ selected }) => selected).map(({ id }) => id),
    customInterests: profile.customInterests,
    exploreEverything: profile.exploreEverything,
    opportunityTypeIds: profile.opportunityTypes.filter(({ selected }) => selected).map(({ id }) => id),
  });
  const [skillQuery, setSkillQuery] = useState("");
  const [customSkillInput, setCustomSkillInput] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(profile.hasPhoto ? "/api/profile-photo" : null);
  const [photoUploaded, setPhotoUploaded] = useState(profile.hasPhoto);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [socialErrors, setSocialErrors] = useState({ linkedin: "", instagram: "", github: "" });
  const [percentage, setPercentage] = useState(completionPercentage);

  const selectedSkillCount = skillIds.length + customSkills.length;
  const filteredSkills = profile.catalogSkills.filter(({ name: skillName }) => skillName.toLowerCase().includes(skillQuery.toLowerCase())
    && !skillIds.some((id) => profile.catalogSkills.find((skill) => skill.id === id)?.name === skillName));
  const selectedInterestNames = [
    ...profile.interests.filter(({ id }) => discoveryPreferences.interestIds.includes(id)).map(({ name }) => name),
    ...discoveryPreferences.customInterests,
    ...(discoveryPreferences.exploreEverything ? ["Explore Everything"] : []),
  ];
  const hasInterestPreference = discoveryPreferences.interestIds.length + discoveryPreferences.customInterests.length > 0 || discoveryPreferences.exploreEverything;

  async function uploadPhoto(file: File | undefined) {
    setError(""); setNotice("");
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("Choose an image smaller than 5 MB."); return; }
    setUploadingPhoto(true);
    try {
      const formData = new FormData(); formData.set("file", file);
      const response = await fetch("/api/profile-photo", { method: "POST", body: formData, cache: "no-store" });
      const result = await response.json() as { saved?: boolean; error?: string };
      if (!response.ok || !result.saved) { setError(result.error ?? "The photo could not be saved. Please try again."); return; }
      setPhotoUploaded(true); setPhotoPreview(URL.createObjectURL(file)); setNotice("Your profile photo has been securely saved.");
    } catch {
      setError("The photo could not be uploaded. Check your connection and retry.");
    } finally { setUploadingPhoto(false); }
  }

  async function removePhoto() {
    if (!photoUploaded || !window.confirm("Remove this profile photo? Your dashboard will stay locked until you upload a replacement.")) return;
    setError(""); setNotice(""); setUploadingPhoto(true);
    try {
      const response = await fetch("/api/profile-photo", { method: "DELETE" });
      const body = await response.json() as { error?: string; completion?: { percentage?: number } };
      if (!response.ok) { setError(body.error ?? "The photo could not be deleted. Please retry."); return; }
      setPhotoUploaded(false); setPhotoPreview(null); setPercentage(body.completion?.percentage ?? 0);
      setNotice("Your photo was removed. Upload a replacement before completing your profile.");
    } catch {
      setError("The photo could not be deleted. Check your connection and retry.");
    } finally { setUploadingPhoto(false); }
  }

  function toggleSkill(id: string) {
    setSkillIds((current) => current.includes(id) ? current.filter((value) => value !== id) : current.length + customSkills.length < 20 ? [...current, id] : current);
  }

  function addCustomSkill() {
    const value = customSkillInput.trim();
    if (value.length < 2 || value.length > 80 || selectedSkillCount >= 20 || [...customSkills, ...profile.catalogSkills.filter((skill) => skillIds.includes(skill.id)).map((skill) => skill.name)].some((nameValue) => nameValue.toLowerCase() === value.toLowerCase())) return;
    setCustomSkills((current) => [...current, value]); setCustomSkillInput(""); setSkillQuery("");
  }

  async function saveCurrentStep(final = false, advance = false) {
    setError(""); setNotice("");
    if (advance && step === 0 && (!photoUploaded || name.trim().length < 2 || bio.trim().length < 20 || bio.trim().length > 500)) {
      setError("Add a profile photo, a full name and an About Me between 20 and 500 characters before continuing."); return;
    }
    if (advance && step === 1 && (!profile.academic.institution || !profile.academic.course || !profile.academic.academicYear || !profile.academic.graduationYear || selectedSkillCount < 1 || !hasInterestPreference)) {
      setError("Your verified academic details, at least one skill and a valid interest preference are required."); return;
    }
    if ((final || (advance && step === 2)) && (!normalizeProfileUrl(linkedin, "linkedin") || !normalizeProfileUrl(instagram, "instagram") || !normalizeProfileUrl(github, "github"))) {
      setSocialErrors({
        linkedin: normalizeProfileUrl(linkedin, "linkedin") ? "" : "Enter a valid LinkedIn personal profile URL, such as linkedin.com/in/your-handle.",
        instagram: normalizeProfileUrl(instagram, "instagram") ? "" : "Enter a valid Instagram profile URL with your username path.",
        github: normalizeProfileUrl(github, "github") ? "" : "Enter a valid GitHub profile URL with your username path.",
      });
      setError("Correct the highlighted social profile URLs before continuing."); return;
    }
    setSocialErrors({ linkedin: "", instagram: "", github: "" });
    if (portfolio.trim() && !normalizedPortfolio(portfolio)) { setError("Portfolio must be a valid HTTPS website URL."); return; }

    const form = new FormData(formRef.current ?? undefined);
    form.set("displayName", name); form.set("bio", bio);
    form.set("linkedin", normalizeProfileUrl(linkedin, "linkedin")); form.set("instagram", normalizeProfileUrl(instagram, "instagram"));
    form.set("github", normalizeProfileUrl(github, "github")); form.set("portfolio", normalizedPortfolio(portfolio));
    form.set("achievements", achievements);
    skillIds.forEach((id) => form.append("skillId", id));
    customSkills.forEach((skill) => form.append("customSkill", skill));
    form.delete("interestId");
    form.delete("customInterest");
    form.delete("exploreEverything");
    form.delete("opportunityTypeId");
    discoveryPreferences.interestIds.forEach((id) => form.append("interestId", id));
    discoveryPreferences.customInterests.forEach((interest) => form.append("customInterest", interest));
    form.append("exploreEverything", discoveryPreferences.exploreEverything ? "true" : "false");
    discoveryPreferences.opportunityTypeIds.forEach((id) => form.append("opportunityTypeId", id));
    achievements.split("\n").map((value) => value.trim()).filter(Boolean).slice(0, 10).forEach((value) => form.append("achievement", value));

    setSaving(true);
    try {
      const result = await saveStudentProfileDraft(form, final);
      if (result && !result.ok) { setError(result.message); return; }
      if (result && result.ok) { setPercentage(result.percentage ?? percentage); setNotice(result.message ?? "Your progress has been saved."); }
      if (advance && !final && step < steps.length - 1) setStep((current) => current + 1);
    } catch {
      setError("We could not save your progress. Please try again.");
    } finally { setSaving(false); }
  }

  return (
    <form ref={formRef} className="grid gap-5" onSubmit={(event) => event.preventDefault()}>
      <Card className="rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-semibold text-brand-ink">Profile completeness</p><p className="mt-1 text-sm text-slate-500">{percentage}% of required information is saved</p></div>
          <span className="rounded-full bg-brand-pale px-3 py-1.5 text-sm font-semibold text-brand-primary-contrast">Step {step + 1} of 4</span>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Profile completion" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand-primary-contrast transition-[width] duration-300" style={{ width: `${percentage}%` }} />
        </div>
        <ol className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((label, index) => <li aria-current={index === step ? "step" : undefined} className={`flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-medium ${step === index ? "bg-brand-pale text-brand-primary-contrast" : index < step ? "text-emerald-800" : "text-slate-500"}`} key={label}>
            <span className={`grid size-6 shrink-0 place-items-center rounded-full ${index < step ? "bg-emerald-100" : "bg-slate-100"}`}>{index < step ? <Check aria-hidden="true" className="size-3" /> : index + 1}</span>{label}
          </li>)}
        </ol>
      </Card>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" id="profile-error" role="alert">{error}</p>}
      {notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">{notice}</p>}

      {step === 0 && <Card className="grid gap-6 rounded-3xl p-5 sm:p-7">
        <div><h2 className="text-xl font-semibold text-brand-ink">Personal profile</h2><p className="mt-2 text-sm leading-6 text-slate-600">A profile photo helps your profile feel personal. It is private to you and Zevunio administrators in this phase.</p></div>
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-full border border-brand-pale bg-brand-pale text-brand-primary-contrast">
            {photoPreview ? <Image src={photoPreview} alt="Profile photo preview" width={112} height={112} unoptimized className="size-full object-cover" /> : <ImagePlus aria-hidden="true" className="size-8" />}
          </div>
          <div>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-ink hover:bg-slate-50">
              {uploadingPhoto ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <ImagePlus aria-hidden="true" className="size-4" />}{photoUploaded ? "Replace photo" : "Upload profile photo"}
              <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload a JPEG, PNG or WebP profile photo" disabled={uploadingPhoto} onChange={(event) => void uploadPhoto(event.target.files?.[0])} />
            </label>
            <p className="mt-2 text-xs leading-5 text-slate-500">JPEG, PNG or WebP · up to 5 MB. The image is resized and metadata is stripped before private storage. No facial recognition is used.</p>
            <p className="mt-1 text-xs font-medium text-slate-700" role="status">{photoUploaded ? "Photo saved" : "Required"}</p>
            {photoUploaded && <button className="mt-2 inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-rose-700 hover:bg-rose-50" disabled={uploadingPhoto} type="button" onClick={() => void removePhoto()}><Trash2 aria-hidden="true" className="size-3.5" />Remove photo</button>}
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField htmlFor="displayName" label="Full name · Required"><Input autoComplete="name" id="displayName" maxLength={100} required value={name} onChange={(event) => setName(event.target.value)} /></FormField>
          <FormField htmlFor="confirmedEmail" label="Confirmed email · Required"><Input id="confirmedEmail" readOnly value={profile.email} /><p className="text-xs text-slate-500">Email changes are confirmed through account settings.</p></FormField>
        </div>
        <FormField htmlFor="bio" label="About Me · Required" hint="Tell other students about your interests, skills, ambitions and the opportunities you want to explore.">
          <textarea className="min-h-32 w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-brand-ink shadow-sm outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-pale" id="bio" maxLength={500} minLength={20} required value={bio} onChange={(event) => setBio(event.target.value)} />
          <p className={`text-right text-xs ${bio.trim().length < 20 || bio.length > 500 ? "text-rose-700" : "text-slate-500"}`} aria-live="polite">{bio.length}/500 · minimum 20</p>
        </FormField>
      </Card>}

      {step === 1 && <Card className="grid gap-6 rounded-3xl p-5 sm:p-7">
        <div><h2 className="text-xl font-semibold text-brand-ink">Academics and skills</h2><p className="mt-2 text-sm leading-6 text-slate-600">Academic details below come from your reviewer-approved record. Updates follow student verification review.</p></div>
        <dl className="grid gap-4 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-500">Verified institution</dt><dd className="mt-1 font-medium text-brand-ink">{profile.academic.institution}</dd><dd className="text-xs text-slate-500">{profile.academic.location || "Location not available"}</dd></div>
          <div><dt className="text-xs text-slate-500">Course or degree</dt><dd className="mt-1 font-medium text-brand-ink">{profile.academic.course || "Awaiting review"}</dd></div>
          <div><dt className="text-xs text-slate-500">Branch or specialisation</dt><dd className="mt-1 font-medium text-brand-ink">{profile.academic.branch || "General / not applicable"}</dd></div>
          <div><dt className="text-xs text-slate-500">Current class or academic year</dt><dd className="mt-1 font-medium text-brand-ink">{profile.academic.academicYear || "Awaiting review"}</dd></div>
          <div><dt className="text-xs text-slate-500">Expected completion</dt><dd className="mt-1 font-medium text-brand-ink">{profile.academic.graduationYear || "Awaiting review"}</dd></div>
        </dl>
        {profile.academic.reverification && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Your academic information needs review before this profile can be completed.</p>}
        <div>
          <h3 className="font-semibold text-brand-ink">Skills · Select up to 20</h3>
          <p className="mt-1 text-sm text-slate-600">Skills are self-reported. Selection does not establish proficiency or certification.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {skillIds.map((id) => { const skill = profile.catalogSkills.find((item) => item.id === id); return skill ? <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-pale px-3 py-1.5 text-sm text-brand-ink" key={id}>{skill.name}<button aria-label={`Remove ${skill.name}`} className="rounded-full p-0.5 hover:bg-brand-pale" type="button" onClick={() => toggleSkill(id)}><X aria-hidden="true" className="size-3.5" /></button></span> : null; })}
            {customSkills.map((skill) => <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm text-brand-ink" key={skill}>{skill}<button aria-label={`Remove ${skill}`} className="rounded-full p-0.5 hover:bg-emerald-100" type="button" onClick={() => setCustomSkills((current) => current.filter((value) => value !== skill))}><X aria-hidden="true" className="size-3.5" /></button></span>)}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input aria-label="Search skills" placeholder="Search skills" value={skillQuery} onChange={(event) => setSkillQuery(event.target.value)} />
            <div className="flex gap-2"><Input aria-label="Add a custom skill" maxLength={80} placeholder="Add another skill" value={customSkillInput} onChange={(event) => setCustomSkillInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addCustomSkill(); } }} /><Button type="button" variant="secondary" disabled={selectedSkillCount >= 20 || customSkillInput.trim().length < 2} onClick={addCustomSkill}><Plus aria-hidden="true" className="size-4" />Add</Button></div>
          </div>
          <div className="mt-3 flex max-h-48 flex-wrap gap-2 overflow-auto rounded-xl border border-slate-100 p-3" aria-label="Skill choices">
            {filteredSkills.slice(0, 80).map((skill) => <button className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-aqua hover:bg-brand-pale disabled:opacity-50" disabled={selectedSkillCount >= 20} key={skill.id} type="button" onClick={() => toggleSkill(skill.id)}>{skill.name}</button>)}
            {!filteredSkills.length && skillQuery && <p className="w-full text-sm text-slate-500">No catalog match. Add it as a custom skill above.</p>}
          </div>
          <p className="mt-2 text-xs text-slate-500" aria-live="polite">{selectedSkillCount} of 20 skills selected</p>
        </div>
        <InterestPreferenceSelector
          categories={profile.interestCategories}
          interests={profile.interests}
          opportunityTypes={profile.opportunityTypes}
          value={discoveryPreferences}
          onChange={setDiscoveryPreferences}
          fieldNames={{ interestIds: "interestId", customInterests: "customInterest", exploreEverything: "exploreEverything", opportunityTypeIds: "opportunityTypeId" }}
          error={hasInterestPreference ? "" : "Choose an interest, add a custom interest, or select Explore Everything."}
        />
      </Card>}

      {step === 2 && <Card className="grid gap-6 rounded-3xl p-5 sm:p-7">
        <div><h2 className="text-xl font-semibold text-brand-ink">Social profiles</h2><p className="mt-2 text-sm leading-6 text-slate-600">These are private self-reported links. Zevunio does not sign in to, fetch or verify social accounts.</p></div>
        <FormField error={socialErrors.linkedin} htmlFor="linkedin" label="LinkedIn profile URL · Required" hint="Example: https://www.linkedin.com/in/your-handle"><Input aria-describedby={socialErrors.linkedin ? "linkedin-hint linkedin-error" : "linkedin-hint"} aria-invalid={Boolean(socialErrors.linkedin)} autoComplete="url" id="linkedin" inputMode="url" placeholder="https://www.linkedin.com/in/your-handle" required value={linkedin} onChange={(event) => setLinkedin(event.target.value)} /></FormField>
        <FormField error={socialErrors.instagram} htmlFor="instagram" label="Instagram profile URL · Required" hint="Example: https://www.instagram.com/your-handle/"><Input aria-describedby={socialErrors.instagram ? "instagram-hint instagram-error" : "instagram-hint"} aria-invalid={Boolean(socialErrors.instagram)} autoComplete="url" id="instagram" inputMode="url" placeholder="https://www.instagram.com/your-handle/" required value={instagram} onChange={(event) => setInstagram(event.target.value)} /></FormField>
        <FormField error={socialErrors.github} htmlFor="github" label="GitHub profile URL · Required" hint="Example: https://github.com/your-handle"><Input aria-describedby={socialErrors.github ? "github-hint github-error" : "github-hint"} aria-invalid={Boolean(socialErrors.github)} autoComplete="url" id="github" inputMode="url" placeholder="https://github.com/your-handle" required value={github} onChange={(event) => setGithub(event.target.value)} /></FormField>
        <FormField htmlFor="portfolio" label="Portfolio website · Optional"><Input autoComplete="url" id="portfolio" inputMode="url" placeholder="https://your-portfolio.example" value={portfolio} onChange={(event) => setPortfolio(event.target.value)} /></FormField>
        <FormField htmlFor="achievements" label="Personal achievements · Optional" hint="Up to 10 short entries, one per line."><textarea className="min-h-28 w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-brand-ink shadow-sm outline-none focus:border-brand-primary focus:ring-4 focus:ring-brand-pale" id="achievements" maxLength={2200} value={achievements} onChange={(event) => setAchievements(event.target.value)} /></FormField>
      </Card>}

      {step === 3 && <Card className="grid gap-5 rounded-3xl p-5 sm:p-7">
        <div><h2 className="text-xl font-semibold text-brand-ink">Review your profile</h2><p className="mt-2 text-sm leading-6 text-slate-600">Check your required details before completing your profile. Private profile information is visible only to you and authorised administrators in this phase.</p></div>
        <div className="grid gap-4 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <p><span className="block text-xs text-slate-500">Full name and confirmed email</span><span className="mt-1 block font-medium text-brand-ink">{name || "Missing full name"}</span><span className="text-slate-600">{profile.email}</span></p>
          <p><span className="block text-xs text-slate-500">Profile photo</span><span className="mt-1 block font-medium text-brand-ink">{photoUploaded ? "Saved" : "Missing"}</span></p>
          <p><span className="block text-xs text-slate-500">Verified institution and academic details</span><span className="mt-1 block font-medium text-brand-ink">{[profile.academic.institution, profile.academic.course, profile.academic.branch, profile.academic.academicYear, profile.academic.graduationYear].filter(Boolean).join(" · ") || "Missing verified details"}</span></p>
          <p><span className="block text-xs text-slate-500">About Me</span><span className="mt-1 block font-medium text-brand-ink">{bio.trim().length} characters</span></p>
          <p><span className="block text-xs text-slate-500">Skills and interests</span><span className="mt-1 block font-medium text-brand-ink">{selectedSkillCount} skill(s) · {selectedInterestNames.join(", ") || "No interests selected"}</span></p>
          <p><span className="block text-xs text-slate-500">Opportunity preferences</span><span className="mt-1 block font-medium text-brand-ink">{discoveryPreferences.opportunityTypeIds.length ? `${discoveryPreferences.opportunityTypeIds.length} preferred type(s)` : "All opportunity types"}</span></p>
          <p><span className="block text-xs text-slate-500">Social profiles</span><span className="mt-1 block font-medium text-brand-ink">{[normalizeProfileUrl(linkedin, "linkedin"), normalizeProfileUrl(instagram, "instagram"), normalizeProfileUrl(github, "github")].filter(Boolean).length} of 3 valid</span></p>
        </div>
        {profile.academic.reverification && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Academic reverification is required before profile completion.</p>}
        <div className="flex items-start gap-3 rounded-xl border border-brand-pale bg-brand-pale p-4 text-sm leading-6 text-brand-deep"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" /><p>Required social links are self-reported and remain private. Requiring social accounts may exclude students who do not use these services. This policy will be reviewed before wider release.</p></div>
      </Card>}

      <div className="flex flex-col-reverse justify-between gap-3 sm:flex-row">
        <Button type="button" variant="secondary" disabled={step === 0 || saving || uploadingPhoto} onClick={() => { setError(""); setNotice(""); setStep((current) => Math.max(0, current - 1)); }}><ArrowLeft aria-hidden="true" className="size-4" />Back</Button>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="quiet" disabled={saving || uploadingPhoto} onClick={() => void saveCurrentStep(false, false)}>{saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}Save progress</Button>
          {step < steps.length - 1 ? <Button type="button" disabled={saving || uploadingPhoto} onClick={() => void saveCurrentStep(false, true)}>{saving ? "Saving…" : "Continue"}<ArrowRight aria-hidden="true" className="size-4" /></Button> : <Button type="button" disabled={saving || uploadingPhoto || !photoUploaded || name.trim().length < 2 || bio.trim().length < 20 || selectedSkillCount < 1 || !hasInterestPreference || !normalizeProfileUrl(linkedin,"linkedin") || !normalizeProfileUrl(instagram,"instagram") || !normalizeProfileUrl(github,"github") || profile.academic.reverification} onClick={() => void saveCurrentStep(true)}>{saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}Complete profile</Button>}
        </div>
      </div>
    </form>
  );
}
