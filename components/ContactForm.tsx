"use client";

import { useState, useRef, FormEvent, useId, useEffect } from "react";
import { usePathname } from "next/navigation";
import emailjs from "@emailjs/browser";
import { motion } from "framer-motion";
import { Send, Loader2, User, Phone, Activity, ChevronDown, ShieldCheck, MapPin, MessageSquare, CircleCheck, CircleAlert } from "lucide-react";
import { siteLocationNames, siteLocations } from "@/lib/siteLocations";

const CRM_LEAD_ENDPOINT = "https://aurevia-crm.onrender.com/api/website-leads";
const CRM_RESPONSE_TIMEOUT_MS = 30_000;
const EMAIL_NOTICE_TIMEOUT_MS = 6_000;

const cityOptions = [...siteLocationNames, "Other"];
const treatmentOptions = ["I'm not sure yet", "LASIK", "Cataract", "Sinus", "Tonsillectomy", "Septoplasty", "Eardrum repair", "Rhinoplasty", "Gynecomastia", "Kidney stones", "Dental", "Liposuction", "Lipoma", "Orthopedic"];

interface ContactFormProps {
  layout?: "wide" | "compact";
  plain?: boolean;
  modalCompact?: boolean;
  initialLocation?: string;
  initialTreatment?: string;
  compactLead?: boolean;
  forceHindi?: boolean;
}

export default function ContactForm({ layout = "compact", plain = false, modalCompact = false, initialLocation, initialTreatment, compactLead = false, forceHindi = false }: ContactFormProps) {
  const pathname = usePathname();
  const isHindi = forceHindi || pathname.startsWith("/hi/");
  const formId = useId().replaceAll(":", "");
  const treatmentListId = `${formId}-treatment-options`;
  const formRef = useRef<HTMLFormElement>(null);
  const submitInFlight = useRef(false);
  const [loading, setLoading] = useState(false);
  const [invalidContact, setInvalidContact] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [campaignLocation, setCampaignLocation] = useState<string | undefined>(initialLocation);
  const [campaignTracking, setCampaignTracking] = useState({ source: "", medium: "", campaign: "", content: "", term: "", landingPage: "" });

  useEffect(() => {
    if (!compactLead) return;
    const params = new URLSearchParams(window.location.search);
    const requestedLocation = params.get("location")?.trim().toLowerCase();
    if (!initialLocation && requestedLocation) {
      const location = siteLocations.find(({ name, slug }) => name.toLowerCase() === requestedLocation || slug === requestedLocation);
      const fallback = cityOptions.find((city) => city.toLowerCase() === requestedLocation);
      setCampaignLocation(location?.name ?? fallback);
    }
    const isShortAdPath = window.location.pathname.startsWith("/gp/");
    const pathParts = window.location.pathname.split("/").filter(Boolean);
    const pathCode = pathParts[pathParts.length - 1] ?? "";
    setCampaignTracking({
      source: params.get("utm_source") ?? (isShortAdPath ? "facebook" : ""),
      medium: params.get("utm_medium") ?? (isShortAdPath ? "paid_social" : ""),
      campaign: params.get("utm_campaign") ?? (isShortAdPath ? pathCode : ""),
      content: params.get("utm_content") ?? (isShortAdPath ? pathCode : ""),
      term: params.get("utm_term") ?? "",
      landingPage: window.location.pathname,
    });
  }, [compactLead, initialLocation]);

  const leadLocation = initialLocation ?? campaignLocation;

  const sendEmail = async (e: FormEvent) => {
    e.preventDefault();
    const form = formRef.current;
    if (!form || submitInFlight.current) return;

    setStatus("idle");
    setInvalidContact(false);
    const serviceID = "service_99t3hcb";
    const templateID = "template_z1t5gbg";
    const publicKey = "oTUcVeYLoEJEImySX";
    const values = new FormData(form);
    const value = (key: string) => String(values.get(key) ?? "").trim();

    const name = value("user_name");
    const phone = value("user_phone");
    const digitCount = phone.replace(/\D/g, "").length;
    if (name.length < 2 || digitCount < 10 || digitCount > 15) {
      setInvalidContact(true);
      setStatus("error");
      return;
    }

    submitInFlight.current = true;
    setLoading(true);
    const controller = new AbortController();
    const responseTimer = setTimeout(() => controller.abort(), CRM_RESPONSE_TIMEOUT_MS);
    try {
      const crmResponse = await fetch(CRM_LEAD_ENDPOINT, {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          city: value("user_city") || leadLocation || "",
          treatment: value("user_treatment") || initialTreatment || "",
          message: value("user_message"),
          utmSource: value("utm_source"),
          utmMedium: value("utm_medium"),
          utmCampaign: value("utm_campaign"),
          utmContent: value("utm_content"),
          utmTerm: value("utm_term"),
          landingPage: value("landing_page") || window.location.pathname,
        }),
      });
      const crmResult = await crmResponse.json().catch(() => null);
      clearTimeout(responseTimer);
      if (!crmResponse.ok || crmResult?.success !== true) {
        if (crmResponse.status === 400) setInvalidContact(true);
        throw new Error("The CRM did not confirm this request.");
      }

      // The CRM is the source of truth. EmailJS remains a secondary notification.
      let mailTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          emailjs.sendForm(serviceID, templateID, form, publicKey),
          new Promise<void>((resolve) => {
            mailTimer = setTimeout(resolve, EMAIL_NOTICE_TIMEOUT_MS);
          }),
        ]);
      } catch {
        // The lead is already in the CRM. Do not log patient data or show a submission failure.
        console.warn("Consultation email notice failed after CRM confirmation.");
      } finally {
        clearTimeout(mailTimer);
      }

      if (compactLead) {
        const query = new URLSearchParams();
        const treatmentValue = value("user_treatment") || initialTreatment || "";
        const locationValue = value("user_city") || leadLocation || "";
        if (treatmentValue) query.set("treatment", treatmentValue);
        if (locationValue) query.set("location", locationValue);
        window.location.assign(`${isHindi ? "/hi" : ""}/thank-you/${query.size ? `?${query.toString()}` : ""}`);
        return;
      }

      setStatus("success");
      form.reset();
      setTimeout(() => setStatus("idle"), 5000);
    } catch {
      setStatus("error");
    } finally {
      clearTimeout(responseTimer);
      submitInFlight.current = false;
      setLoading(false);
    }
  };

  const submitError = invalidContact
    ? (isHindi ? "कृपया अपना नाम और सही फ़ोन नंबर दर्ज करें।" : "Enter your name and a valid phone number with 10 to 15 digits.")
    : (isHindi ? "हम आपके अनुरोध की पुष्टि नहीं कर सके। कृपया बाद में कोशिश करें या हमें कॉल करें।" : "We couldn't confirm your request. Please try again later or call us directly.");

  const formElement = (
    <form ref={formRef} onSubmit={sendEmail} className={`healthcare-form space-y-6 w-full ${modalCompact ? "consultation-compact-form" : ""}`}>
      <div className={modalCompact ? "consultation-compact-grid grid grid-cols-2" : layout === "wide" ? "grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4" : "space-y-6"}>
        
        <div className="space-y-2">
          <label htmlFor={`${formId}-name`} className="block text-sm font-semibold text-[#254654] mb-2">{isHindi ? "???? ???" : "Your name"}</label>
          <div className="relative group">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-[#03045E]/40 group-focus-within:text-[#03045E] transition-colors" size={20} />
            <input id={`${formId}-name`} type="text" name="user_name" autoComplete="name" required placeholder={isHindi ? "???? ??? ?????" : "Enter your name"} className="w-full pl-12 pr-4 py-4 rounded-xl bg-[#F4F8FB] border border-[#173f50]/15 focus:bg-white focus:border-[#147D86] focus:ring-4 focus:ring-[#147D86]/10 outline-none transition-all font-medium text-[#183d4b] placeholder:text-[#667d84]" />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor={`${formId}-phone`} className="block text-sm font-semibold text-[#254654] mb-2">{isHindi ? "???? ????" : "Phone number"}</label>
          <div className="relative group">
            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-[#03045E]/40 group-focus-within:text-[#03045E] transition-colors" size={20} />
            <input id={`${formId}-phone`} type="tel" name="user_phone" autoComplete="tel" required placeholder="+91 98765 4XXXX" className="w-full pl-12 pr-4 py-4 rounded-xl bg-[#F4F8FB] border border-[#173f50]/15 focus:bg-white focus:border-[#147D86] focus:ring-4 focus:ring-[#147D86]/10 outline-none transition-all font-medium text-[#183d4b] placeholder:text-[#667d84]" />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor={initialLocation ? undefined : `${formId}-city`} className="block text-sm font-semibold text-[#254654] mb-2">{isHindi ? "???" : "City"}</label>
          {initialLocation ? <>
            <input type="hidden" name="user_city" value={initialLocation} />
            <div className="flex min-h-[54px] items-center gap-3 rounded-xl border border-[#173f50]/15 bg-[#eef6f5] px-4 py-3 font-semibold text-[#183d4b]">
              <MapPin size={19} className="shrink-0 text-[#147D86]" />
              <span>{initialLocation}</span>
              <span className="ml-auto text-xs font-medium text-[#5f747b]">{isHindi ? "?? ??? ??" : "From this page"}</span>
            </div>
          </> : <div className="relative group">
            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-[#03045E]/40 group-focus-within:text-[#03045E] transition-colors" size={20} />
            <select id={`${formId}-city`} name="user_city" required defaultValue="" className="w-full pl-12 pr-10 py-4 rounded-xl bg-[#F4F8FB] border border-[#173f50]/15 focus:bg-white focus:border-[#147D86] focus:ring-4 focus:ring-[#147D86]/10 outline-none transition-all appearance-none text-[#183d4b] font-medium cursor-pointer">
              <option value="" disabled>{isHindi ? "??? ?????..." : "Select a City..."}</option>
              {cityOptions.map((city, index) => (<option key={index} value={city}>{city === "Other" && isHindi ? "????" : city}</option>))}
            </select>
            <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 text-[#03045E]/40 pointer-events-none" size={20} />
          </div>}
        </div>

        <div className="space-y-2">
          <label htmlFor={`${formId}-treatment`} className="block text-sm font-semibold text-[#254654] mb-2">{isHindi ? "?? ??? ????? ?? ???? ??? ??? ???? ????? ????" : "Which treatment would you like to discuss?"}</label>
          <div className="relative group">
            <Activity className="absolute left-4 top-1/2 -translate-y-1/2 text-[#03045E]/40 group-focus-within:text-[#03045E] transition-colors" size={20} />
            <input id={`${formId}-treatment`} type="text" name="user_treatment" list={treatmentListId} defaultValue={initialTreatment ?? ""} required autoComplete="off" placeholder={isHindi ? "????: ??????????, ????? ?? ???? ????? ?????" : "e.g. Cataract, LASIK or type another treatment"} className="w-full pl-12 pr-4 py-4 rounded-xl bg-[#F4F8FB] border border-[#173f50]/15 focus:bg-white focus:border-[#147D86] focus:ring-4 focus:ring-[#147D86]/10 outline-none transition-all font-medium text-[#183d4b] placeholder:text-[#667d84]" />
            <datalist id={treatmentListId}>
              {treatmentOptions.map((treatment) => {
                const hindiLabels: Record<string, string> = { "I'm not sure yet": "??? ?? ????", "LASIK": "????? (LASIK)", "Cataract": "??????????", "Sinus": "?????", "Tonsillectomy": "??????? ??????", "Septoplasty": "??????????????", "Eardrum repair": "??? ?? ????? ?? ??????", "Liposuction": "?????????", "Lipoma": "???????", "Rhinoplasty": "?????????????", "Gynecomastia": "???????????????", "Kidney stones": "????? ?????", "Dental": "?????? ?? ?????", "Orthopedic": "??????????" };
                return <option key={treatment} value={treatment} label={isHindi ? hindiLabels[treatment] ?? treatment : treatment} />;
              })}
            </datalist>
          </div>
          <p className="text-xs leading-relaxed text-[#5f747b]">{isHindi ? "???? ?? ????? ?? ???? ????? ??? ??????" : "Choose a suggestion or type the treatment in your own words."}</p>
        </div>

        <div className={`space-y-2 ${layout === "wide" ? "md:col-span-2" : ""} ${modalCompact ? "consultation-message-field" : ""}`}>
          <label htmlFor={`${formId}-message`} className="block text-sm font-semibold text-[#254654] mb-2">{isHindi ? "?? ??? ????? ????????" : "Anything else you would like us to know?"}</label>
          <div className="relative group">
            <MessageSquare className="absolute left-4 top-4 text-[#03045E]/40 group-focus-within:text-[#03045E] transition-colors" size={20} />
            <textarea id={`${formId}-message`} name="user_message" placeholder={isHindi ? "???? ?????? ?? ???? ?? ???? ??? ??? ????????? ?????..." : "A few lines about your concern or questions..."} rows={modalCompact ? 2 : layout === "wide" ? 3 : 4} className="w-full pl-12 pr-4 py-4 rounded-xl bg-[#F4F8FB] border border-[#173f50]/15 focus:bg-white focus:border-[#147D86] focus:ring-4 focus:ring-[#147D86]/10 outline-none transition-all font-medium text-[#183d4b] placeholder:text-[#667d84] resize-y" />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <motion.button
          whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} disabled={loading} type="submit"
          className="w-full bg-[#03045E] hover:bg-[#023E8A] text-white py-4 rounded-xl font-bold text-lg flex items-center justify-center gap-2 shadow-xl shadow-indigo-950/20 transition-all duration-300 disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {loading ? <><Loader2 className="animate-spin" /> {isHindi ? "???? ?? ??? ??..." : "Processing..."}</> : <><Send size={20} /> {isHindi ? "??????? ?? ??? ?????? ?????" : "Request my consultation"}</>}
        </motion.button>
      </div>

      <div className="flex items-start justify-center gap-2 text-xs text-[#03045E]/60 mt-4 max-w-md mx-auto text-center font-medium leading-relaxed">
        <ShieldCheck size={16} className="text-[#00B5B8] shrink-0 mt-0.5" />
        <span>{isHindi ? "???? ??????? ?? ????? ???? ??????? ?? ???? ?? ??? ????? ???? ????? ?? ???? ??? ????????? ?? ??? ???? ???? ???? ??????" : "Your details are used only to set up your consultation. We never share them with hospitals before your consent."}</span>
      </div>

      {status === "success" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-emerald-50 border border-emerald-200 text-emerald-700 p-4 rounded-xl text-center font-medium flex items-center justify-center gap-2">
          <CircleCheck size={19} aria-hidden="true" /> <span>{isHindi ? "??????? ??? ???? ?? ??? ???????? ????? ??? 30 ???? ?? ???? ???? ?????? ??????" : "Thank you for booking your consultation. We'll contact you within 30 minutes."}</span>
        </motion.div>
      )}
      {status === "error" && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-center font-medium">
          <CircleAlert size={19} aria-hidden="true" /> {submitError}
        </motion.div>
      )}
    </form>
  );

  const compactLeadElement = (
    <form ref={formRef} onSubmit={sendEmail} className="healthcare-form compact-lead-form">
      <input type="hidden" name="utm_source" value={campaignTracking.source} readOnly />
      <input type="hidden" name="utm_medium" value={campaignTracking.medium} readOnly />
      <input type="hidden" name="utm_campaign" value={campaignTracking.campaign} readOnly />
      <input type="hidden" name="utm_content" value={campaignTracking.content} readOnly />
      <input type="hidden" name="utm_term" value={campaignTracking.term} readOnly />
      <input type="hidden" name="landing_page" value={campaignTracking.landingPage} readOnly />
      {leadLocation ? <>
        <input type="hidden" name="user_city" value={leadLocation} readOnly />
        <p className="compact-lead-location"><MapPin size={14} aria-hidden="true" /><span>{isHindi ? "?????" : "Location"}: {leadLocation}</span></p>
      </> : (
        <label className="compact-lead-field">
          <span>{isHindi ? "???" : "City"}</span>
          <select name="user_city" required defaultValue="">
            <option value="" disabled>{isHindi ? "??? ?????" : "Select your city"}</option>
            {cityOptions.map((city) => <option key={city} value={city}>{city === "Other" && isHindi ? "????" : city}</option>)}
          </select>
        </label>
      )}
      <input type="hidden" name="user_treatment" defaultValue={initialTreatment ?? ""} />
      <input type="hidden" name="user_message" defaultValue="Treatment-page callback request" />
      <label className="compact-lead-field">
        <span>{isHindi ? "???? ???" : "Your name"}</span>
        <input type="text" name="user_name" autoComplete="name" required placeholder={isHindi ? "???? ??? ?????" : "Enter your name"} />
      </label>
      <label className="compact-lead-field">
        <span>{isHindi ? "?????? ????" : "Contact number"}</span>
        <input type="tel" name="user_phone" autoComplete="tel" inputMode="tel" minLength={7} maxLength={20} required placeholder={isHindi ? "+91 ?? ??? ???? ???? ?????" : "Enter your phone number"} />
      </label>
      <button type="submit" disabled={loading} className="compact-lead-submit">
        {loading ? <><Loader2 size={17} className="animate-spin" />{isHindi ? "???? ?? ??? ??." : "Sending."}</> : <>{isHindi ? "????? ?????? ????" : "Contact me"}<Send size={16} /></>}
      </button>
      <p className="compact-lead-privacy"><ShieldCheck size={14} aria-hidden="true" />{isHindi ? "????? ??? ???? ???? ?????? ??????" : "Your details stay private. Our team will be in touch."}</p>
      {status === "success" && <p role="status" className="compact-lead-status success">{isHindi ? "??????? ??? ???? ?? ??? ???????? ????? ??? 30 ???? ?? ???? ???? ?????? ??????" : "Thank you for booking your consultation. We'll contact you within 30 minutes."}</p>}
      {status === "error" && <p role="alert" className="compact-lead-status error">{submitError}</p>}
    </form>
  );

  if (compactLead) return compactLeadElement;

  if (plain) return formElement;

  return (
    <div className="relative w-full mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        className="relative bg-white/90 backdrop-blur-xl border border-white/60 rounded-[2rem] shadow-2xl overflow-hidden"
      >
        <div className="bg-[#0B485B] p-6 text-center text-white">
          <h3 className="text-2xl font-bold mb-2 font-newsreader tracking-tight">{isHindi ? "???????? ???????" : "Request Free Consultation"}</h3>
          <p className="text-white/70 text-sm md:text-base font-medium">{isHindi ? "???????? ?? ?????? ???? ????" : "Expert medical advice is just a click away"}</p>
        </div>
        <div className="p-6 md:p-8">{formElement}</div>
      </motion.div>
    </div>
  );
}

