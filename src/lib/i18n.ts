// Lightweight, dependency-free i18n: rather than extracting every string
// to an invented key name (a huge, error-prone rewrite across an app this
// size), t() is called with the literal English text as its own key. The
// Spanish dictionary below maps that exact English string to its
// translation; anything not yet in the dictionary just falls back to
// English, so a missing entry degrades gracefully instead of crashing or
// showing a raw key. {placeholders} in a string are substituted from the
// `vars` object -- use this for any text that wraps a name, date, or
// other dynamic value, since word order differs between languages.
export type Locale = "en" | "es";

export function makeT(locale: Locale | null | undefined) {
  const dict = locale === "es" ? ES : null;
  return function t(key: string, vars?: Record<string, string | number>): string {
    let s = dict?.[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        s = s.split(`{${k}}`).join(String(v));
      }
    }
    return s;
  };
}

export const LANGUAGES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "es", label: "Español" },
];

// ---- Spanish dictionary -----------------------------------------------
// Organized loosely by the page it's first used on, since that's how it
// gets built up and reviewed -- not meant as a strict namespace boundary,
// a handful of common words (Save, Cancel, Date...) are intentionally
// reused across many pages.
const ES: Record<string, string> = {
  // Shared nav / chrome
  Settings: "Configuración",
  FAQ: "Preguntas frecuentes",
  "Sign out": "Cerrar sesión",

  // Common actions/words reused across many pages
  Save: "Guardar",
  "Save changes": "Guardar cambios",
  Cancel: "Cancelar",
  Delete: "Eliminar",
  Add: "Añadir",
  Edit: "Editar",
  Date: "Fecha",
  Notes: "Notas",
  Optional: "Opcional",
  "(optional)": "(opcional)",
  Back: "Atrás",
  Loading: "Cargando",
  Yes: "Sí",
  No: "No",
  Today: "Hoy",

  // Profile page
  "Let's start with the basics": "Empecemos con lo básico",
  "Your profile": "Tu perfil",
  "Just your contact info to start — quick and easy. You can update any of this any time it changes.":
    "Solo tu información de contacto para empezar — rápido y fácil. Puedes actualizar esto cuando cambie.",
  "Update any of this any time it changes.": "Actualiza esta información cuando cambie.",
  "Full name": "Nombre completo",
  "Preferred name / nickname": "Nombre preferido / apodo",
  "Date of birth": "Fecha de nacimiento",
  Phone: "Teléfono",
  Email: "Correo electrónico",
  "Your timezone": "Tu zona horaria",
  "For virtual sessions — this is what session times get shown in for you.":
    "Para sesiones virtuales — así es como se te mostrarán los horarios de las sesiones.",
  "App language": "Idioma de la aplicación",
  "Emergency contact": "Contacto de emergencia",
  Name: "Nombre",
  "Physician / provider": "Médico / proveedor",
  Continue: "Continuar",
  "Signed documents": "Documentos firmados",
  "View all →": "Ver todo →",
  "Nothing assigned yet.": "Nada asignado todavía.",
  signed: "firmado",
  read: "leído",
  "needs review": "necesita revisión",
  "Payment history": "Historial de pagos",
  "No payments recorded yet.": "Aún no hay pagos registrados.",
  "Training history": "Historial de entrenamiento",
  "{count} session logged": "{count} sesión registrada",
  "{count} sessions logged": "{count} sesiones registradas",
  "View →": "Ver →",
  "Your data": "Tus datos",
  "Download everything tracked here for you — sessions, check-ins, measurements, documents you've signed, all of it — for your own records any time, including if you ever stop training with Mickey.":
    "Descarga todo lo registrado aquí para ti — sesiones, controles, medidas, documentos que has firmado, todo — para tus propios registros en cualquier momento, incluso si algún día dejas de entrenar con Mickey.",
  "Download my data": "Descargar mis datos",

  // Shared across many client pages
  "No profile linked yet": "Perfil aún no vinculado",
  "Your coach hasn't linked your login to a client profile yet. Check back soon, or reach out.":
    "Tu entrenadora todavía no ha vinculado tu cuenta a un perfil de cliente. Vuelve a revisar pronto, o contáctala.",

  // Dashboard
  "+{n} snacks today": "+{n} meriendas hoy",
  "+{n} snack today": "+{n} merienda hoy",
  "meals today": "comidas hoy",
  "Movement this week": "Movimiento esta semana",
  "In-person": "En persona",
  Solo: "Solo",
  "Week {week} of this phase · Cycle {cycle}": "Semana {week} de esta fase · Ciclo {cycle}",
  "Hey, {name}": "Hola, {name}",
  "Today's assignments": "Tareas de hoy",
  "✓ All caught up for today — nice work.": "✓ Todo listo por hoy — ¡buen trabajo!",
  "Workout day": "Día de entrenamiento",
  "✓ Logged": "✓ Registrado",
  "View today →": "Ver hoy →",
  "✓ {count}/{goal} logged": "✓ {count}/{goal} registrado",
  "{count}/{goal} — log a meal →": "{count}/{goal} — registra una comida →",
  "✓ Done": "✓ Hecho",
  "Mark done": "Marcar como hecho",
  "You hit milestones!": "¡Alcanzaste logros!",
  "You hit a milestone!": "¡Alcanzaste un logro!",
  "View your milestones →": "Ver tus logros →",
  "Needs your review": "Necesita tu revisión",
  "{count} documents to review": "{count} documentos por revisar",
  "{count} document to review": "{count} documento por revisar",
  "Review →": "Revisar →",
  "{amount} overdue": "{amount} vencido",
  "since {date} — training is on hold until it's paid.":
    "desde {date} — el entrenamiento está en pausa hasta que se pague.",
  "Your spot is on hold": "Tu lugar está en pausa",
  "You're not currently scheduled for sessions — the weekly $10 retainer keeps your app access and reserves your spot for whenever you're ready to come back. Reach out to Mickey when you want to resume.":
    "Actualmente no tienes sesiones programadas — el pago semanal de $10 mantiene tu acceso a la aplicación y reserva tu lugar para cuando estés listo/a para volver. Contacta a Mickey cuando quieras retomar.",
  "Sessions paused": "Sesiones en pausa",
  "A late cancellation fee is outstanding — your upcoming sessions are paused until it's paid. Send it using one of the methods below, then your schedule picks back up right away.":
    "Tienes un cargo pendiente por cancelación tardía — tus próximas sesiones están en pausa hasta que se pague. Envíalo usando uno de los métodos abajo, y tu horario se reanudará de inmediato.",
  "Next session": "Próxima sesión",
  "Join video call →": "Unirse a la videollamada →",
  "This is a video session — Mickey will share the call link.":
    "Esta es una sesión por video — Mickey compartirá el enlace de la llamada.",
  "Cancelling now is under {hours} hours notice — this will count as a late cancellation.":
    "Cancelar ahora es con menos de {hours} horas de aviso — esto contará como una cancelación tardía.",
  "Cancelling now is under {hours} hours notice and will count as a late cancellation. Cancel anyway?":
    "Cancelar ahora es con menos de {hours} horas de aviso y contará como una cancelación tardía. ¿Cancelar de todas formas?",
  "Cancel this session? This can't be undone.": "¿Cancelar esta sesión? Esto no se puede deshacer.",
  "Request reschedule": "Solicitar reprogramación",
  "View your schedule →": "Ver tu horario →",
  Program: "Programa",
  "Last updated {date}": "Última actualización: {date}",
  "Not updated yet": "Aún no actualizado",
  "No session booked right now — Mickey updates your program directly on her own cadence.":
    "No tienes ninguna sesión reservada en este momento — Mickey actualiza tu programa directamente a su propio ritmo.",
  "Want a video session or a check-in call? Book one above.":
    "¿Quieres una sesión por video o una llamada de seguimiento? Reserva una arriba.",
  "Need dedicated time to talk something through? Book a check-in call above.":
    "¿Necesitas tiempo dedicado para hablar de algo? Reserva una llamada de seguimiento arriba.",
  "View your program →": "Ver tu programa →",
  "Payment due": "Pago pendiente",
  "{description}, due {date}": "{description}, vence el {date}",
  "Your goals": "Tus metas",
  "Programmed Days": "Días programados",
  "Sessions with Mickey": "Sesiones con Mickey",
  "Pending requests": "Solicitudes pendientes",
  "Mickey proposed a different time:": "Mickey propuso otro horario:",
  "at {time}": "a las {time}",
  "(you asked for {date}{time})": "(pediste {date}{time})",
  "Works for me": "Me funciona",
  "Doesn't work": "No me funciona",
  "Check-in call": "Llamada de seguimiento",
  pending: "pendiente",
  "My program": "Mi programa",
  "This week's exercises & cues": "Ejercicios y señales de esta semana",
  "My Workouts": "Mis entrenamientos",
  "Repeat a freestyle workout": "Repetir un entrenamiento libre",
  "Freestyle workouts you and your coach built together -- repeat any of them on your own anytime.":
    "Entrenamientos libres que hiciste con tu entrenadora -- repite cualquiera de ellos por tu cuenta cuando quieras.",
  "When your coach names a freestyle workout you've done together, it'll show up here to repeat.":
    "Cuando tu entrenadora le dé nombre a un entrenamiento libre que hicieron juntas, aparecerá aquí para que lo repitas.",
  "Done {n} times": "Hecho {n} veces",
  "Last done {date}": "Última vez el {date}",
  "Repeat this workout": "Repetir este entrenamiento",
  "Log today's weights and notes for each move -- the exercises, sets & reps carry over from last time.":
    "Registra los pesos y notas de hoy para cada movimiento -- los ejercicios, series y repeticiones se mantienen igual que la última vez.",
  "My schedule": "Mi horario",
  "View & manage your sessions": "Ver y administrar tus sesiones",
  Nutrition: "Nutrición",
  "Goal: {n} cal/day": "Meta: {n} cal/día",
  "Log meals, hunger & fullness": "Registra comidas, hambre y saciedad",
  Habits: "Hábitos",
  "Track your daily habits": "Da seguimiento a tus hábitos diarios",
  "My progress": "Mi progreso",
  "Photos, measurements & trends": "Fotos, medidas y tendencias",
  Community: "Comunidad",
  "See what the group's up to": "Mira qué está haciendo el grupo",
  More: "Más",
  "Log a daily check-in": "Registrar un check-in diario",
  "Symptom log": "Registro de síntomas",
  "Track how you're feeling": "Registra cómo te sientes",
  Milestones: "Logros",
  "Wellness guide": "Guía de bienestar",
  Documents: "Documentos",
  "{n} new": "{n} nuevos",
  "Payment plan": "Plan de pago",
  "Book a check-in call": "Reservar una llamada de seguimiento",
  "Book a video session": "Reservar una sesión por video",
  "Recent sessions": "Sesiones recientes",
  "No sessions yet": "Aún no hay sesiones",
  "Once your coach logs a session, it'll show up here.":
    "Cuando tu entrenadora registre una sesión, aparecerá aquí.",
  "Rating: {n}/5": "Calificación: {n}/5",
  "Want to support the work?": "¿Quieres apoyar este trabajo?",

  // Schedule
  "Your schedule": "Tu horario",
  "A ${amount} late cancellation fee is outstanding. Your upcoming sessions are paused until it's paid — send it using one of the methods below, and your schedule will pick back up right away.":
    "Tienes un cargo pendiente de ${amount} por cancelación tardía. Tus próximas sesiones están en pausa hasta que se pague — envíalo usando uno de los métodos abajo, y tu horario se reanudará de inmediato.",
  Completed: "Completada",
  Cancelled: "Cancelada",
  "Late cancelled": "Cancelada tarde",
  Rescheduled: "Reprogramada",
  "Not yet logged": "Aún no registrada",
  "Cancellation policy": "Política de cancelación",
  "Cancelling with less than {hours} hours notice counts as a late cancellation. A first one is just noted — every one after that within 16 weeks brings a $10 fee and pauses your sessions until it's paid.":
    "Cancelar con menos de {hours} horas de aviso cuenta como una cancelación tardía. La primera solo se anota — cada una después de esa dentro de 16 semanas trae un cargo de $10 y pausa tus sesiones hasta que se pague.",
  'Want more "me time"?': "¿Quieres más tiempo para ti?",
  "Ask for an extra session or a different time.": "Pide una sesión extra o un horario diferente.",
  "Request time": "Solicitar horario",
  "← Prev": "← Anterior",
  "Next →": "Siguiente →",
  "No session that day": "No hay sesión ese día",
  "Tap a highlighted date on the calendar to see details.":
    "Toca una fecha resaltada en el calendario para ver los detalles.",
  Sunday: "Domingo",
  Monday: "Lunes",
  Tuesday: "Martes",
  Wednesday: "Miércoles",
  Thursday: "Jueves",
  Friday: "Viernes",
  Saturday: "Sábado",
  Scheduled: "Programada",
  "Mickey cancelled": "Mickey canceló",
  "you cancelled": "tú cancelaste",
  "Nothing on the schedule this day.": "No hay nada programado este día.",
  "Mickey cancelled this one — no fee, and you've got a free reschedule whenever works for you.":
    "Mickey canceló esta — sin cargo, y tienes una reprogramación gratuita para cuando te convenga.",
  "Moved to {date}": "Movida al {date}",
  "No exact time on file for this one — cancelling won't be checked against the 12-hour notice window.":
    "No hay una hora exacta registrada para esta — cancelar no se verificará contra la ventana de aviso de 12 horas.",

  // Phase names (PHASES in lib/constants.ts) -- shown via PhaseBanner
  "Phase 1 — Stability": "Fase 1 — Estabilidad",
  "Phase 2 — Strength": "Fase 2 — Fuerza",
  "Phase 3 — Size": "Fase 3 — Volumen",
  "Phase 4 — Speed": "Fase 4 — Velocidad",
  "N/A": "N/D",

  // Program
  "Your program": "Tu programa",
  "View past workouts →": "Ver entrenamientos pasados →",
  "No program assigned yet": "Aún no hay un programa asignado",
  "Once your coach builds out your care profile's program, it'll show up here.":
    "Cuando tu entrenadora arme el programa de tu perfil, aparecerá aquí.",
  "Day {n}: {label}": "Día {n}: {label}",
  "Forgot to log it the same day? Change the date to when you actually did it — logging it late is totally fine.":
    "¿Se te olvidó registrarlo el mismo día? Cambia la fecha a cuando realmente lo hiciste — registrarlo tarde está totalmente bien.",
  "Before you start — how was your day outside the gym?":
    "Antes de empezar — ¿cómo estuvo tu día fuera del gimnasio?",
  "Sleep — e.g. 7 hrs": "Sueño — ej. 7 hrs",
  "Water — e.g. 64 oz": "Agua — ej. 64 oz",
  "Food — on track / off track": "Alimentación — en orden / fuera de orden",
  "Energy — e.g. Good": "Energía — ej. Buena",
  "Mood — e.g. Steady": "Ánimo — ej. Estable",
  "Enter what you used and how it felt as you go, then log the whole day at the bottom.":
    "Anota lo que usaste y cómo te sentiste a medida que avanzas, y registra todo el día al final.",
  "Swapped from {name}": "Cambiado de {name}",
  "About this movement": "Sobre este movimiento",
  "▶ Watch demo": "▶ Ver demostración",
  "Back to prescribed: {name}": "Volver al prescrito: {name}",
  "Swap this movement": "Cambiar este movimiento",
  "Easier: {name}": "Más fácil: {name}",
  "Harder: {name}": "Más difícil: {name}",
  "Similar: {name}": "Similar: {name}",
  "Weight used": "Peso usado",
  "Notes (optional)": "Notas (opcional)",
  "Photo or video of your form (optional)": "Foto o video de tu forma (opcional)",
  "Anything else about how this session felt?": "¿Algo más sobre cómo se sintió esta sesión?",
  "Rate this workout to complete it": "Califica este entrenamiento para completarlo",
  "Log this workout": "Registrar este entrenamiento",
  "✓ Saved — Day {n} is logged.": "✓ Guardado — el Día {n} está registrado.",
  Check: "Revisa",
  "your history": "tu historial",
  "if you want to double check or remove an entry.": "si quieres verificar o eliminar un registro.",
  "✓ Already logged today — logging again below will add a second entry.":
    "✓ Ya registrado hoy — registrar de nuevo abajo añadirá una segunda entrada.",
  "You already logged this day today — save a second entry anyway?":
    "Ya registraste este día hoy — ¿guardar una segunda entrada de todos modos?",
  "Log this workout again": "Registrar este entrenamiento de nuevo",
  "Adjust sets (currently {sets})": "Ajustar series (actualmente {sets})",
  "Adjust sets": "Ajustar series",
  "e.g. 4": "ej. 4",
  "Reset to prescribed ({sets})": "Restablecer al prescrito ({sets})",
  "Adjust reps (currently {reps})": "Ajustar repeticiones (actualmente {reps})",
  "Adjust reps": "Ajustar repeticiones",
  "e.g. 12": "ej. 12",
  "Reset to prescribed ({reps})": "Restablecer al prescrito ({reps})",
  "Delete this logged workout? This can't be undone.":
    "¿Eliminar este entrenamiento registrado? Esto no se puede deshacer.",
  "Did something else active?": "¿Hiciste algo más activo?",
  "A class, a walk, a workout with friends — log it from the Activity tab instead of here, so it doesn't get counted as one of your prescribed program days.":
    "Una clase, una caminata, un entrenamiento con amigos — regístralo desde la pestaña de Actividad en vez de aquí, para que no cuente como uno de tus días de programa prescritos.",
  "Go to Activity log →": "Ir al registro de actividad →",

  // Habits
  "Set a cadence or target for anything you want to build consistency on. For a simple habit, tap a day to cycle it through a level —":
    "Define una frecuencia o meta para algo en lo que quieras ser constante. Para un hábito simple, toca un día para cambiar entre niveles —",
  teal: "verde azulado",
  gold: "dorado",
  pink: "rosa",
  "→ clear. Use it however makes sense to you — done/not done, or how mild to severe something was.":
    "→ vacío. Úsalo como te tenga sentido — hecho/no hecho, o qué tan leve a severo fue algo.",
  "← Prev week": "← Semana anterior",
  "Next week →": "Semana siguiente →",
  "No habits yet": "Aún no hay hábitos",
  "Add something you want to build consistency on — a stretch, a med, a walk, anything.":
    "Añade algo en lo que quieras ser constante — un estiramiento, un medicamento, una caminata, lo que sea.",
  "Delete {name}": "Eliminar {name}",
  "Pause {name}": "Pausar {name}",
  "Level {n} — tap to change": "Nivel {n} — toca para cambiar",
  "Tap to log": "Toca para registrar",
  "New habit (e.g. stretch before bed)": "Nuevo hábito (ej. estirar antes de dormir)",
  "from coach": "de tu entrenadora",
  "this week": "esta semana",
  "{n}-day streak": "racha de {n} días",
  Pause: "Pausar",
  Log: "Registrar",
  "Paused habits ({n})": "Hábitos en pausa ({n})",
  Unpause: "Reactivar",
  "+ Add a habit": "+ Añadir un hábito",
  "Edit habit": "Editar hábito",
  When: "Cuándo",
  Anytime: "Cualquier momento",
  "Evening / nighttime routine": "Rutina nocturna",
  Evening: "Nocturno",
  "(last night)": "(anoche)",
  "An evening/nighttime routine shows up on your dashboard the next morning as last night's, not today's -- so you're reminded about the night that already happened.":
    "Una rutina nocturna aparece en tu panel la mañana siguiente como la de anoche, no la de hoy -- para recordarte la noche que ya pasó.",
  Category: "Categoría",
  Movement: "Movimiento",
  Recovery: "Recuperación",
  Mindset: "Mentalidad",
  Frequency: "Frecuencia",
  "Every day": "Todos los días",
  "Weekdays (Mon-Fri)": "Días de semana (lun-vie)",
  "Specific days": "Días específicos",
  "A number of times per week": "Un número de veces por semana",
  "If \"Specific days\" — which ones": "Si es \"Días específicos\" — cuáles",
  Sun: "Dom",
  Mon: "Lun",
  Tue: "Mar",
  Wed: "Mié",
  Thu: "Jue",
  Fri: "Vie",
  Sat: "Sáb",
  "If \"A number of times per week\" — how many":
    "Si es \"Un número de veces por semana\" — cuántas",
  "e.g. 3": "ej. 3",
  Tracking: "Seguimiento",
  "Simple check (done / not done, or mild to severe)":
    "Marca simple (hecho / no hecho, o leve a severo)",
  "A number each day (e.g. glasses of water)": "Un número cada día (ej. vasos de agua)",
  "Target (quantity habits only)": "Meta (solo hábitos numéricos)",
  "e.g. 8": "ej. 8",
  Unit: "Unidad",
  "e.g. glasses": "ej. vasos",
  "target {n}": "meta {n}",
  "Notes to yourself (optional)": "Notas para ti misma (opcional)",
  "Any detail that helps you remember what this means":
    "Cualquier detalle que te ayude a recordar qué significa esto",
  "Note for today (optional)": "Nota de hoy (opcional)",

  // Symptoms
  "Not turned on for your account": "No está activado para tu cuenta",
  "This one's optional and off by default — ask your coach if you'd like it enabled.":
    "Esto es opcional y está desactivado por defecto — pídele a tu entrenadora que lo active si lo deseas.",
  "A private place to keep track of anything you might want to bring up with a doctor or physical therapist. Tap a day to cycle it through a level —":
    "Un espacio privado para llevar registro de cualquier cosa que quieras mencionar a un médico o fisioterapeuta. Toca un día para cambiar entre niveles —",
  "→ clear. Sharing with your coach is entirely up to you, day by day.":
    "→ vacío. Compartir con tu entrenadora depende totalmente de ti, día a día.",
  "Nothing tracked yet": "Aún no hay nada registrado",
  "Add something you want to keep an eye on — a joint, a symptom, anything.":
    "Añade algo que quieras vigilar — una articulación, un síntoma, lo que sea.",
  "New symptom (e.g. right knee ache)": "Nuevo síntoma (ej. dolor en la rodilla derecha)",
  "Notes & sharing this week": "Notas y compartidos esta semana",
  "shared with coach": "compartido con la entrenadora",
  "Optional — when it happens, what helps, etc.": "Opcional — cuándo sucede, qué ayuda, etc.",
  "Share this entry with my coach": "Compartir esta entrada con mi entrenadora",
  "Has a note — tap to also set a level": "Tiene una nota — toca para también poner un nivel",
  "Describe a day": "Describe un día",
  "Write about a symptom in words, with or without tapping a level above.":
    "Escribe sobre un síntoma con palabras, hayas tocado un nivel arriba o no.",
  "What happened, what helped, anything you'd want to remember":
    "Qué pasó, qué ayudó, cualquier cosa que quieras recordar",
  "Save note": "Guardar nota",

  // Nutrition
  "Nutrition log": "Registro de nutrición",
  "Use whatever style fits you — a quick photo, hunger/fullness and satisfaction notes, numbers, or any mix. Nothing here is required.":
    "Usa el estilo que mejor te funcione — una foto rápida, notas de hambre/saciedad y satisfacción, números, o cualquier combinación. Nada aquí es obligatorio.",
  "Your daily calorie goal": "Tu meta diaria de calorías",
  cal: "cal",
  Meal: "Comida",
  "e.g. Lunch": "ej. Almuerzo",
  Photo: "Foto",
  "(easiest option — just snap it, no description needed)":
    "(la opción más fácil — solo tómala, no necesitas describirla)",
  "What did you eat?": "¿Qué comiste?",
  "Hunger before (1–10)": "Hambre antes (1–10)",
  "Fullness after (1–10)": "Saciedad después (1–10)",
  "Satisfaction (1–5)": "Satisfacción (1–5)",
  Calories: "Calorías",
  "Protein (g)": "Proteína (g)",
  "Carbs (g)": "Carbohidratos (g)",
  "Fat (g)": "Grasa (g)",
  "Save entry": "Guardar entrada",
  "Saving…": "Guardando…",
  "Food photo": "Foto de comida",
  "hunger {n}/10": "hambre {n}/10",
  "fullness {n}/10": "saciedad {n}/10",
  "satisfaction {n}/5": "satisfacción {n}/5",
  "{n} cal": "{n} cal",
  "{n}g protein": "{n}g proteína",
  "{n}g carbs": "{n}g carbohidratos",
  "{n}g fat": "{n}g grasa",
  "Log from a recipe": "Registrar desde una receta",
  "My recipes →": "Mis recetas →",
  "Choose a recipe": "Elige una receta",
  "Servings eaten": "Porciones comidas",
  "Food allergies or intolerances (write \"none\" if you don't have any)": "Alergias o intolerancias alimentarias (escribe \"ninguna\" si no tienes)",
  "Food allergies": "Alergias alimentarias",
  "Update": "Actualizar",
  "Do you have any food allergies or intolerances?": "¿Tienes alergias o intolerancias alimentarias?",
  "Mickey sees this when sending you meal ideas.": "Mickey ve esto cuando te envía ideas de comidas.",
  "e.g. peanuts, dairy": "ej. cacahuates, lácteos",
  "None": "Ninguna",
  "No food allergies": "Sin alergias alimentarias",
  "Write your allergies, or tap “No food allergies.”": "Escribe tus alergias o toca “Sin alergias alimentarias”.",
  "That didn't save. Please try again, or tell Mickey directly.": "No se guardó. Inténtalo de nuevo o díselo a Mickey directamente.",
  "Meal ideas from Mickey": "Ideas de comidas de Mickey",
  "Just ideas, not a plan. Try one, change it up, or skip it.": "Solo son ideas, no un plan. Prueba una, cámbiala u omítela.",
  "I ate this": "Comí esto",
  "Not for me": "No es para mí",
  "Added to today's log ✓": "Agregado al registro de hoy ✓",
  "Something went wrong. Please try again.": "Algo salió mal. Inténtalo de nuevo.",
  "That idea isn't available anymore.": "Esa idea ya no está disponible.",
  "Breakfast": "Desayuno",
  "Lunch": "Almuerzo",
  "Dinner": "Cena",
  "Snack": "Merienda",
  "Amount": "Cantidad",
  "servings / units": "porciones / unidades",
  "grams (g)": "gramos (g)",
  "ounces (oz)": "onzas (oz)",
  "pounds (lb)": "libras (lb)",
  "cups": "tazas",
  "tablespoons (tbsp)": "cucharadas (tbsp)",
  "teaspoons (tsp)": "cucharaditas (tsp)",
  "fluid ounces (fl oz)": "onzas líquidas (fl oz)",
  "milliliters (ml)": "mililitros (ml)",
  "Estimate: we don't know what this food weighs by volume, so this treats it like water. Grams or ounces will be more accurate.": "Estimación: no sabemos cuánto pesa este alimento por volumen, así que se calcula como si fuera agua. Los gramos u onzas serán más precisos.",
  "Log it": "Registrarlo",
  "Save a recipe": "Guarda una receta",
  "to log a meal you eat often in one tap instead of re-entering it every time.":
    "para registrar una comida que comes seguido en un toque, en vez de volver a escribirla cada vez.",
  "📋 recipe": "📋 receta",
  "📋 {n} servings": "📋 {n} porciones",

  // Recipes (client's cookbook)
  "My recipes": "Mis recetas",
  "Save a recipe once -- meal-prep batches, go-to meals, anything you eat more than once -- then call it back from your nutrition log instead of re-entering the macros every time.":
    "Guarda una receta una vez -- lotes de meal-prep, comidas de siempre, cualquier cosa que comas más de una vez -- y luego vuelve a usarla desde tu registro de nutrición en vez de volver a escribir los macros cada vez.",
  "No recipes yet": "Aún no hay recetas",
  "Add one below -- enter the nutrition info for the whole batch and how many servings it makes, and the app works out the rest.":
    "Añade una abajo -- ingresa la información nutricional del lote completo y cuántas porciones rinde, y la aplicación calcula el resto.",
  "{n} servings": "{n} porciones",
  "per serving": "por porción",
  "Ingredients": "Ingredientes",
  "Instructions": "Instrucciones",
  "Edit recipe": "Editar receta",
  "Paused recipes ({n})": "Recetas en pausa ({n})",
  "+ Add a recipe": "+ Añadir una receta",
  "Recipe name": "Nombre de la receta",
  "e.g. Bean salad": "ej. Ensalada de frijoles",
  "Servings this batch makes": "Porciones que rinde este lote",
  "Nutrition for the whole batch -- not per serving, the app works that out":
    "Nutrición del lote completo -- no por porción, la aplicación calcula eso",
  "Ingredients (optional)": "Ingredientes (opcional)",
  "One per line": "Uno por línea",
  "Instructions (optional)": "Instrucciones (opcional)",
  "← Back to nutrition log": "← Volver al registro de nutrición",

  // Check-in
  "Log a check-in": "Registrar un check-in",
  Sleep: "Sueño",
  "e.g. 7 hrs": "ej. 7 hrs",
  Water: "Agua",
  "e.g. 64 oz": "ej. 64 oz",
  Food: "Alimentación",
  "On track / off track": "En orden / fuera de orden",
  Energy: "Energía",
  "e.g. Good": "ej. Buena",
  Mood: "Ánimo",
  "e.g. Steady": "ej. Estable",
  "Anything else?": "¿Algo más?",
  "Totally optional": "Totalmente opcional",
  "Save check-in": "Guardar check-in",
  "Past check-ins": "Check-ins anteriores",
  "No check-ins yet": "Aún no hay check-ins",
  "Check-ins you or your coach log will show up here.":
    "Los check-ins que registres tú o tu entrenadora aparecerán aquí.",
  "logged by you": "registrado por ti",
  "logged by your coach": "registrado por tu entrenadora",

  // Milestones
  "Things to look forward to, and things we've already celebrated together.":
    "Cosas por las que esperar, y cosas que ya hemos celebrado juntas.",
  "To look forward to": "Por venir",
  "Nothing set yet": "Aún no hay nada establecido",
  "Your coach will add milestones here for you to work toward.":
    "Tu entrenadora añadirá logros aquí para que trabajes hacia ellos.",
  "Target: {date}": "Meta: {date}",
  "Celebrated 🎉": "Celebrado 🎉",

  // FAQ
  "Using the app, what to expect from coaching with Mickey, and a few general fitness basics. Tap a question to expand it — for the full wellness education (movement, nutrition, mindset, recovery), see your":
    "Cómo usar la aplicación, qué esperar del entrenamiento con Mickey, y algunos conceptos básicos de fitness. Toca una pregunta para expandirla — para la educación completa de bienestar (movimiento, nutrición, mentalidad, recuperación), consulta tu",
  "Wellness Guide": "Guía de Bienestar",
  "Tutorials: What Each Part Does": "Tutoriales: Qué hace cada parte",
  Emergency: "Emergencia",
  Announcement: "Anuncio",
  "Mickey replied": "Mickey respondió",
  Dashboard: "Panel principal",
  Schedule: "Horario",
  Symptoms: "Síntomas",
  Profile: "Perfil",
  "Payment plan / Payment history": "Plan de pago / Historial de pagos",
  "Your home base -- your next session, quick links to log a workout or check in, and anything that needs your attention.":
    "Tu base principal — tu próxima sesión, enlaces rápidos para registrar un entrenamiento o hacer un check-in, y cualquier cosa que necesite tu atención.",
  'See upcoming and past sessions, request a new time, reschedule, or cancel. Any group class or workshop Mickey\'s sharing shows up here too, with an "I\'m interested" button.':
    'Ve tus sesiones próximas y pasadas, solicita un nuevo horario, reprograma o cancela. Cualquier clase grupal o taller que Mickey comparta también aparece aquí, con un botón de "Me interesa".',
  "Your current workout, organized by phase. Open a day, enter what you used and how it felt as you go, then log the whole day at the bottom.":
    "Tu entrenamiento actual, organizado por fase. Abre un día, anota lo que usaste y cómo te sentiste a medida que avanzas, y registra todo el día al final.",
  "Log meals and notes between nutrition-coaching sessions, whenever Mickey has you tracking something there.":
    "Registra comidas y notas entre sesiones de nutrición, cuando Mickey te pida hacer seguimiento de algo ahí.",
  "Daily habits you and Mickey agree on -- tap one to mark it done for the day.":
    "Hábitos diarios que acuerdas con Mickey — toca uno para marcarlo como hecho ese día.",
  "A private daily tracker for anything you want to monitor -- visible only to you and Mickey, never on Community.":
    "Un rastreador diario privado para cualquier cosa que quieras monitorear — visible solo para ti y Mickey, nunca en Comunidad.",
  "Add a progress photo any time. Measurements Mickey logs during check-ins show up here too, with trend lines.":
    "Añade una foto de progreso en cualquier momento. Las medidas que Mickey registra durante los check-ins también aparecen aquí, con líneas de tendencia.",
  "A running record of wins and achievements Mickey marks for you along the way.":
    "Un registro continuo de logros que Mickey va marcando para ti en el camino.",
  "An optional board to post wins, questions, or photos that other clients can see and support.":
    "Un tablero opcional para publicar logros, preguntas o fotos que otros clientes pueden ver y apoyar.",
  "Anything Mickey's sent you to read or sign, plus any service check-in that's due.":
    "Cualquier cosa que Mickey te haya enviado para leer o firmar, además de cualquier check-in de servicio pendiente.",
  "Movement, nutrition, mindset, and recovery education to read at your own pace.":
    "Educación sobre movimiento, nutrición, mentalidad y recuperación para leer a tu propio ritmo.",
  "Turn on notifications, pick your own color scheme, or download all your data.":
    "Activa las notificaciones, elige tu propio esquema de color, o descarga todos tus datos.",
  "Your contact info, emergency contact, timezone, and language.":
    "Tu información de contacto, contacto de emergencia, zona horaria e idioma.",
  "See or switch your payment plan, and look back at everything you've paid.":
    "Consulta o cambia tu plan de pago, y revisa todo lo que has pagado.",
  "Using the App": "Usando la Aplicación",
  "How do I log a workout?": "¿Cómo registro un entrenamiento?",
  "Program → open the day you did, enter what you used and how it felt as you go, then log the whole day at the bottom. It saves to your history and marks that day complete.":
    "Programa → abre el día que hiciste, anota lo que usaste y cómo te sentiste a medida que avanzas, y registra todo el día al final. Se guarda en tu historial y marca ese día como completo.",
  "How do I request a different session time, or reschedule?": "¿Cómo solicito un horario de sesión diferente, o reprogramo?",
  'Schedule → "Request time," or tap an upcoming session and choose "Request reschedule." Mickey will confirm or suggest another time — it\'s a request, not an automatic booking.':
    'Horario → "Solicitar horario," o toca una próxima sesión y elige "Solicitar reprogramación." Mickey confirmará o sugerirá otro horario — es una solicitud, no una reserva automática.',
  "How do I cancel a session?": "¿Cómo cancelo una sesión?",
  "Schedule → tap the day → Cancel. Please give at least 12 hours notice if you can — see the cancellation policy below for what happens if you can't.":
    "Horario → toca el día → Cancelar. Por favor avisa con al menos 12 horas de anticipación si puedes — consulta la política de cancelación abajo para saber qué pasa si no puedes.",
  "What counts as a late cancellation?": "¿Qué cuenta como una cancelación tardía?",
  "Cancelling with less than 12 hours notice, tracked on a rolling 16-week cycle. What happens next depends on your payment plan. Monthly: your first 2 in that window are just noted, no penalty — the 3rd adds a $10 fee. Pay-as-you-go: your first is noted, no penalty — the 2nd adds a $20 fee. Either way, your upcoming sessions pause until the fee is paid, and free cancellations don't roll over once a 16-week cycle passes with no late cancellation.":
    "Cancelar con menos de 12 horas de aviso, registrado en un ciclo continuo de 16 semanas. Lo que pasa después depende de tu plan de pago. Mensual: tus primeras 2 en esa ventana solo se anotan, sin penalización — la 3ª añade un cargo de $10. Pago por sesión: la primera se anota, sin penalización — la 2ª añade un cargo de $20. De cualquier forma, tus próximas sesiones se pausan hasta que se pague el cargo, y las cancelaciones gratuitas no se acumulan una vez que pasa un ciclo de 16 semanas sin ninguna cancelación tardía.",
  "Can I switch between monthly and pay-as-you-go?": "¿Puedo cambiar entre mensual y pago por sesión?",
  "Yes, any time — Profile → Payment plan. You'll read and agree to the terms of whichever plan you're switching to before it takes effect. A fee that's already been charged stays owed no matter which plan you switch to afterward. Switching from monthly to pay-as-you-go forfeits any free cancellation beyond pay-as-you-go's smaller allotment (an unused first one still carries over) and moves you to the $20 rate. Switching from pay-as-you-go to monthly never restores a free cancellation you've already used — only your future fee rate drops, to $10.":
    "Sí, en cualquier momento — Perfil → Plan de pago. Leerás y aceptarás los términos del plan al que te cambies antes de que entre en vigor. Un cargo que ya se haya generado permanece pendiente sin importar a qué plan te cambies después. Cambiar de mensual a pago por sesión hace que pierdas cualquier cancelación gratuita más allá del cupo menor de pago por sesión (una primera sin usar sí se traslada) y te mueve a la tarifa de $20. Cambiar de pago por sesión a mensual nunca restaura una cancelación gratuita que ya hayas usado — solo baja tu tarifa futura de cargo, a $10.",
  "What if Mickey has to cancel on me instead?": "¿Qué pasa si Mickey tiene que cancelarme a mí?",
  "You'll never be charged or lose anything for it — it's marked as her cancellation, you get a free reschedule, and no fee ever applies. You'll get an email as soon as it happens, and she'll usually follow up by text too.":
    "Nunca se te cobrará ni perderás nada por eso — se marca como su cancelación, obtienes una reprogramación gratuita, y nunca aplica ningún cargo. Recibirás un correo tan pronto como suceda, y ella normalmente también te escribirá por mensaje de texto.",
  "How do I track progress photos or measurements?": "¿Cómo hago seguimiento de fotos de progreso o medidas?",
  "Progress → add a photo any time (front/side/back, whatever you want) right from your phone. Measurements are logged by Mickey during your check-ins and show up on the same page with trend lines.":
    "Progreso → añade una foto en cualquier momento (de frente/lado/espalda, lo que quieras) directamente desde tu teléfono. Las medidas las registra Mickey durante tus controles y aparecen en la misma página con líneas de tendencia.",
  "What's the Community board?": "¿Qué es el tablero de Comunidad?",
  "An optional space to post wins, questions, or photos that every other client can see and support — not just Mickey. It asks you to read and sign a short agreement the first time you open it, since it's the one place your own posts are visible to people besides your coach. Nothing you track privately (progress photos, measurements, etc.) ever shows up there unless you choose to post it yourself.":
    "Un espacio opcional para publicar logros, preguntas o fotos que todos los demás clientes pueden ver y apoyar — no solo Mickey. Te pide que leas y firmes un breve acuerdo la primera vez que lo abres, ya que es el único lugar donde tus propias publicaciones son visibles para personas además de tu entrenadora. Nada de lo que registras en privado (fotos de progreso, medidas, etc.) aparece ahí a menos que decidas publicarlo tú misma/o.",
  "Can I get a copy of everything tracked about me?": "¿Puedo obtener una copia de todo lo registrado sobre mí?",
  'Yes — Profile → "Download my data" gives you a full export of your sessions, check-ins, measurements, documents, and everything else, any time you want it.':
    'Sí — Perfil → "Descargar mis datos" te da una exportación completa de tus sesiones, controles, medidas, documentos, y todo lo demás, cuando quieras.',
  "I train virtually — will session times show up in my own timezone?": "Entreno virtualmente — ¿los horarios de sesión aparecerán en mi propia zona horaria?",
  "Once your timezone is set on your Profile page, yes — your schedule, next-session card, and reminder emails all convert automatically. If a time still looks off, double check that field is set correctly.":
    "Una vez que tu zona horaria esté configurada en tu página de Perfil, sí — tu horario, la tarjeta de próxima sesión, y los correos de recordatorio se convierten automáticamente. Si un horario todavía se ve incorrecto, verifica que ese campo esté configurado correctamente.",
  "What's a check-in call?": "¿Qué es una llamada de seguimiento?",
  "A one-time, {minutes}-minute call for anything that needs more time than a quick message — getting a home setup or equipment situated, going deep on something specific, whatever comes up. Available whether you train in-person or virtually. Book one anytime from your dashboard.":
    "Una llamada única de {minutes} minutos para cualquier cosa que necesite más tiempo que un mensaje rápido — organizar tu configuración en casa o equipo, profundizar en algo específico, lo que surja. Disponible ya sea que entrenes en persona o virtualmente. Resérvala cuando quieras desde tu panel.",
  "Can I pause training without losing my spot?": "¿Puedo pausar el entrenamiento sin perder mi lugar?",
  "Yes — a membership hold. There's no session schedule while you're on hold, but a flat $10/week retainer keeps your app access active and reserves your spot rather than opening it up to someone else. Ask Mickey to start or end a hold for you.":
    "Sí — una pausa de membresía. No hay horario de sesiones mientras estás en pausa, pero un pago fijo semanal de $10 mantiene tu acceso a la aplicación activo y reserva tu lugar en vez de abrirlo a alguien más. Pídele a Mickey que active o termine una pausa para ti.",
  "Working With Mickey": "Trabajando con Mickey",
  "What's your training philosophy?": "¿Cuál es tu filosofía de entrenamiento?",
  "NASM-based strength and movement coaching built around four progressive phases — Stability, Strength, Size, and Speed — paired with Intuitive Eating nutrition guidance. Training with purpose and intention, not punishment or obsession.":
    "Entrenamiento de fuerza y movimiento basado en NASM, construido alrededor de cuatro fases progresivas — Estabilidad, Fuerza, Volumen y Velocidad — junto con orientación nutricional de Alimentación Intuitiva. Entrenar con propósito e intención, no como castigo u obsesión.",
  "What do the four phases mean?": "¿Qué significan las cuatro fases?",
  "Stability builds control and movement quality first. Strength adds load once that foundation is solid. Size focuses on muscle-building volume. Speed layers in power and athleticism. Everyone starts wherever makes sense for their body, not necessarily at phase one.":
    "Estabilidad primero construye control y calidad de movimiento. Fuerza añade carga una vez que esa base es sólida. Volumen se enfoca en el volumen de construcción muscular. Velocidad agrega potencia y capacidad atlética. Cada persona empieza donde tenga sentido para su cuerpo, no necesariamente en la fase uno.",
  "Why don't we count calories or talk about earning/burning food?": "¿Por qué no contamos calorías ni hablamos de ganar/quemar comida?",
  "Nutrition coaching here is based on Intuitive Eating — building body awareness and trusting your hunger and fullness cues instead of rules, guilt, or restriction. It's general wellness education, not medical nutrition therapy, and isn't a replacement for a licensed dietitian or physician if you need one.":
    "El coaching de nutrición aquí se basa en Alimentación Intuitiva — construir conciencia corporal y confiar en tus señales de hambre y saciedad en vez de reglas, culpa o restricción. Es educación general de bienestar, no terapia nutricional médica, y no reemplaza a un dietista o médico con licencia si lo necesitas.",
  "What certifications does Mickey hold?": "¿Qué certificaciones tiene Mickey?",
  "NASM-based training plus certified specializations in Pain-Free Movement, Glute Development, Behavior Change, Senior Fitness, Bodybuilding, Strength & Conditioning, and Nutrition.":
    "Entrenamiento basado en NASM más especializaciones certificadas en Movimiento Sin Dolor, Desarrollo de Glúteos, Cambio de Comportamiento, Fitness para Adultos Mayores, Fisicoculturismo, Fuerza y Acondicionamiento, y Nutrición.",
  "What's the difference between in-person and virtual?": "¿Cuál es la diferencia entre en persona y virtual?",
  "In-person means standing sessions with Mickey in person — hands-on support like assisted stretching, foam rolling, and Theragun work, billed per session. Virtual means your program is built and updated in the app on Mickey's own cadence, with no standing calls by default, for a flat $90/month. A standalone written program (no ongoing coaching at all) is also available.":
    "En persona significa sesiones fijas con Mickey en persona — apoyo práctico como estiramiento asistido, rodillo de espuma, y trabajo con Theragun, facturado por sesión. Virtual significa que tu programa se arma y actualiza en la aplicación a su propio ritmo, sin llamadas fijas por defecto, por una tarifa fija de $90/mes. También hay disponible un programa escrito independiente (sin coaching continuo).",
  "Can I add video sessions to either mode?": "¿Puedo añadir sesiones por video a cualquiera de los dos modos?",
  'Yes, if Mickey\'s turned the video session add-on on for your profile — check your dashboard for a "Book a video session" option. It works the same whether you\'re in-person or virtual: propose a time, pay the ${rate} balance via Cash App or Zelle, and Mickey confirms the timeslot once it clears. Sessions run {minutes} minutes. Once confirmed, a "Join video call" link shows up on your dashboard and schedule for that session.':
    'Sí, si Mickey activó la opción de sesión por video para tu perfil — revisa tu panel para ver la opción "Reservar una sesión por video." Funciona igual ya sea en persona o virtual: propón un horario, paga el saldo de ${rate} vía Cash App o Zelle, y Mickey confirma el horario una vez que se procese. Las sesiones duran {minutes} minutos. Una vez confirmado, aparecerá un enlace de "Unirse a la videollamada" en tu panel y horario para esa sesión.',
  "I'm on the virtual plan with no session booked — what happens?": "Estoy en el plan virtual sin ninguna sesión reservada — ¿qué pasa?",
  "Your dashboard shows when your program was last updated instead of a next-session time. Mickey updates it directly on her own cadence — nothing for you to schedule. Want dedicated time to talk something through? Book a check-in call, or a video session if you have the add-on.":
    "Tu panel muestra cuándo se actualizó tu programa por última vez en vez de un horario de próxima sesión. Mickey lo actualiza directamente a su propio ritmo — no hay nada que tengas que programar. ¿Quieres tiempo dedicado para hablar de algo? Reserva una llamada de seguimiento, o una sesión por video si tienes esa opción.",
  "What equipment do I need for a virtual session?": "¿Qué equipo necesito para una sesión virtual?",
  "Depends entirely on what that session is for. Prop your phone up somewhere Mickey can see you clearly — at home or at your own gym — with whatever the session calls for. A check-in or form-coaching conversation needs nothing special, but if you're working a movement like a heavy deadlift, you'll need to be somewhere with weight heavy enough to actually show it. Ask ahead of time if you're not sure what a given session needs.":
    "Depende totalmente de para qué sea esa sesión. Coloca tu teléfono en algún lugar donde Mickey pueda verte con claridad — en casa o en tu propio gimnasio — con lo que la sesión requiera. Una conversación de seguimiento o corrección de forma no necesita nada especial, pero si estás trabajando un movimiento como un peso muerto pesado, necesitarás estar en un lugar con peso suficiente para realmente mostrarlo. Pregunta con anticipación si no estás segura/o de qué necesita una sesión en particular.",
  "Do you work with injuries, chronic conditions, or older adults?": "¿Trabajas con lesiones, condiciones crónicas, o adultos mayores?",
  "Yes — programs are built around your actual health history and current limitations, not a generic template. Always tell Mickey about any condition, injury, or medication change as soon as it comes up, not just at intake.":
    "Sí — los programas se construyen alrededor de tu historial de salud real y limitaciones actuales, no una plantilla genérica. Siempre cuéntale a Mickey sobre cualquier condición, lesión, o cambio de medicamento tan pronto como surja, no solo en la admisión inicial.",
  "What's expected of me as a client?": "¿Qué se espera de mí como cliente?",
  "Honesty, mainly. Say when something hurts, when life gets in the way, when motivation dips. Mickey can only adjust to what you actually tell her — she can't feel what's happening in your body, so communicating your limits in the moment is your job, not something to push through quietly.":
    "Honestidad, principalmente. Di cuando algo duele, cuando la vida se interpone, cuando baja la motivación. Mickey solo puede ajustar según lo que realmente le digas — ella no puede sentir lo que pasa en tu cuerpo, así que comunicar tus límites en el momento es tu responsabilidad, no algo para aguantar en silencio.",
  "Do you offer mutual aid, bartering, or sliding scale?":
    "¿Ofreces ayuda mutua, trueque, o escala móvil?",
  "Yes to all three. Mutual aid and bartering — trading a skill or service for sessions — is always welcome, just ask. If full price isn't an option at all right now, you (or someone new) can apply for sliding scale directly.":
    "Sí a las tres. La ayuda mutua y el trueque — intercambiar una habilidad o servicio por sesiones — siempre son bienvenidos, solo pregunta. Si el precio completo no es una opción en este momento, tú (o alguien nuevo) puede solicitar la escala móvil directamente.",
  "General Fitness Basics": "Conceptos Básicos de Fitness",
  "How often should I be training?": "¿Con qué frecuencia debería entrenar?",
  "Depends entirely on your program, goals, and recovery — that's exactly what your care track and phase are built around. Ask Mickey directly if you're ever unsure whether to add or pull back a session.":
    "Depende totalmente de tu programa, metas, y recuperación — eso es exactamente para lo que están construidos tu plan de cuidado y fase. Pregúntale directamente a Mickey si alguna vez no estás segura/o si añadir o reducir una sesión.",
  "Is it normal to be sore after a session?": "¿Es normal tener dolor muscular después de una sesión?",
  "Some soreness in the day or two after, especially with something new, is normal. Sharp pain, pain during the movement itself, or soreness that isn't easing up after a few days isn't — tell Mickey either way so she can adjust.":
    "Algo de dolor muscular en el día o dos siguientes, especialmente con algo nuevo, es normal. El dolor agudo, dolor durante el movimiento mismo, o dolor que no mejora después de unos días no lo es — dile a Mickey de cualquier forma para que pueda ajustar.",
  "What if an exercise feels like too much?": "¿Qué pasa si un ejercicio se siente como demasiado?",
  "Say so, right then. Every program is guidance, not a demand — you're always free to modify, scale back, or skip a movement based on how your body actually feels that day.":
    "Dilo, en ese momento. Todo programa es una guía, no una exigencia — siempre eres libre de modificar, reducir, o saltarte un movimiento según cómo se sienta realmente tu cuerpo ese día.",
  "I'm nervous about starting — is that normal?": "Estoy nerviosa/o por empezar — ¿es normal?",
  "Completely. Most people feel that way walking in. Sessions are built to meet you exactly where you are, not to prove anything.":
    "Totalmente. La mayoría de las personas se sienten así al entrar. Las sesiones están diseñadas para encontrarte exactamente donde estás, no para demostrar nada.",
  "Do I need to warm up or stretch on my own?": "¿Necesito calentar o estirar por mi cuenta?",
  "Your program accounts for warm-up as part of each session — you don't need a separate routine unless Mickey specifically gives you one.":
    "Tu programa incluye el calentamiento como parte de cada sesión — no necesitas una rutina separada a menos que Mickey te dé una específicamente.",

  // Request a session time
  "Booking is on hold": "Las reservas están en pausa",
  "You have an outstanding balance, so new session requests are disabled until it's paid. Send it below and you're clear to book again right away.":
    "Tienes un saldo pendiente, así que las nuevas solicitudes de sesión están deshabilitadas hasta que se pague. Envíalo abajo y podrás reservar de nuevo de inmediato.",
  "Request to reschedule {date}": "Solicitar reprogramar {date}",
  "Request a session time": "Solicitar un horario de sesión",
  "Propose a time that works for you — your coach will confirm or suggest another.":
    "Propón un horario que te funcione — tu entrenadora confirmará o sugerirá otro.",
  "That didn't go through": "Eso no se procesó",
  "New date": "Nueva fecha",
  "Preferred date": "Fecha preferida",
  "Preferred time": "Hora preferida",
  "No specific time — Mickey will confirm": "Sin hora específica — Mickey confirmará",
  "Mickey isn't available on that day of the week — pick a different date.":
    "Mickey no está disponible ese día de la semana — elige otra fecha.",
  "Time is in your timezone ({tz}).": "La hora está en tu zona horaria ({tz}).",
  Note: "Nota",
  "Anything your coach should know": "Cualquier cosa que tu entrenadora deba saber",
  "Send request": "Enviar solicitud",

  // History
  "Past workouts": "Entrenamientos pasados",
  "Everything you've logged, most recent first.": "Todo lo que has registrado, lo más reciente primero.",
  "Coached session": "Sesión con entrenadora",
  "Solo workout": "Entrenamiento en solitario",
  Activity: "Actividad",
  "Once you log a workout from My program, or an activity from Activity log, it'll show up here.":
    "Cuando registres un entrenamiento desde Mi programa, o una actividad desde el registro de Actividad, aparecerá aquí.",
  "💛 Waived through Give Back To Community": "💛 Exonerado a través de Give Back To Community",
  "💛 ${amount} value — covered through Give Back To Community":
    "💛 valor de ${amount} — cubierto a través de Give Back To Community",
  "💛 Covered through Give Back To Community": "💛 Cubierto a través de Give Back To Community",
  "(swapped from {name})": "(cambiado de {name})",
  "prescribed movement": "movimiento prescrito",
  "Current eating patterns / habits": "Patrones / hábitos alimenticios actuales",
  "Goals discussed": "Metas discutidas",
  "Meal plan / recommendations given": "Plan de comidas / recomendaciones dadas",
  "Challenges or barriers": "Retos o barreras",
  "Follow-up action items": "Acciones de seguimiento",

  // Activity log
  "Activity log": "Registro de actividad",
  "A class, a walk, a workout with friends — anything active that wasn't one of your prescribed program days. Log a prescribed workout from":
    "Una clase, una caminata, un entrenamiento con amigos — cualquier cosa activa que no fue uno de tus días de programa prescritos. Registra un entrenamiento prescrito desde",
  "instead, so it counts toward that.": "en su lugar, para que cuente para eso.",
  "Choose one": "Elige uno",
  Class: "Clase",
  "Workout with friends": "Entrenamiento con amigos",
  Mobility: "Movilidad",
  "Active recovery / walk": "Recuperación activa / caminata",
  Other: "Otro",
  Type: "Tipo",
  Duration: "Duración",
  "e.g. 30 min": "ej. 30 min",
  "Save activity": "Guardar actividad",
  "Once you log an activity above, it'll show up here.": "Cuando registres una actividad arriba, aparecerá aquí.",
  "Activity photo": "Foto de actividad",
  "Log a workout (sets, reps, weight)": "Registra un entrenamiento (series, repeticiones, peso)",
  "Track your own sets, reps, and weight for a workout you did on your own — no prescribed program needed, just fill in what you did.":
    "Registra tus propias series, repeticiones y peso de un entrenamiento que hiciste por tu cuenta — no necesitas un programa prescrito, solo completa lo que hiciste.",
  "Workout name": "Nombre del entrenamiento",
  "e.g. Leg day": "ej. día de piernas",
  Exercises: "Ejercicios",
  Exercise: "Ejercicio",
  Sets: "Series",
  Reps: "Repeticiones",
  "Leave a row blank to skip it.": "Deja una fila en blanco para omitirla.",
  "Save workout": "Guardar entrenamiento",
  "Logged workouts show up in": "Los entrenamientos registrados aparecen en",
  "and feed your strength trends on": "y alimentan tus tendencias de fuerza en",
  Progress: "Progreso",

  // Payment History
  "Payment History": "Historial de Pagos",
  "Every payment on your account, plus any sessions covered through Give Back To Community.":
    "Cada pago en tu cuenta, más cualquier sesión cubierta a través de Give Back To Community.",
  "Total received through Give Back To Community": "Total recibido a través de Give Back To Community",
  "Nothing here yet": "Nada aquí todavía",
  "Payments and covered sessions will show up here as they happen.":
    "Los pagos y sesiones cubiertas aparecerán aquí a medida que ocurran.",
  "paid {date}": "pagado {date}",
  "due {date}": "vence {date}",
  waived: "condonado",
  value: "valor",

  // Progress
  "Your measurement trends and strength progress, all in one place.":
    "Tus tendencias de medidas y progreso de fuerza, todo en un solo lugar.",
  "Progress photos": "Fotos de progreso",
  Angle: "Ángulo",
  "Not specified": "No especificado",
  Front: "Frente",
  Side: "Lado",
  "Back (angle)": "Espalda",
  front: "frente",
  side: "lado",
  back: "espalda",
  other: "otro",
  "Add photo": "Añadir foto",
  "A photo is required.": "Se requiere una foto.",
  "Progress photo {date}": "Foto de progreso {date}",
  Measurements: "Medidas",
  "No measurements yet": "Aún no hay medidas",
  "Your coach logs these during your monthly assessment — they'll show up here once the first one's in.":
    "Tu entrenadora registra esto durante tu evaluación mensual — aparecerán aquí una vez que se registre la primera.",
  "Weight trend": "Tendencia de peso",
  Latest: "Más reciente",
  "Measurement history": "Historial de medidas",
  Weight: "Peso",
  Neck: "Cuello",
  Chest: "Pecho",
  Waist: "Cintura",
  Hips: "Cadera",
  "Thigh L": "Muslo I",
  "Thigh R": "Muslo D",
  "Bicep L": "Bíceps I",
  "Bicep R": "Bíceps D",
  "Strength progress": "Progreso de fuerza",
  "Nothing to show yet": "Aún no hay nada que mostrar",
  "Once weights are logged with your sessions, each movement's progress will show up here.":
    "Cuando se registren pesos con tus sesiones, el progreso de cada movimiento aparecerá aquí.",
  "PR: {weight} ({date})": "PR: {weight} ({date})",
  "Latest: {weight}": "Más reciente: {weight}",

  // Community
  "Before you can post or read the community board, take a minute to read and sign this — it explains what other clients can see.":
    "Antes de poder publicar o leer el tablero de comunidad, tómate un minuto para leer y firmar esto — explica qué pueden ver los demás clientes.",
  "Type your full legal name to sign": "Escribe tu nombre legal completo para firmar",
  "I have read and agree to the terms above": "He leído y acepto los términos anteriores",
  "Sign & agree": "Firmar y aceptar",
  "A shared space for everyone Mickey coaches — post a win, a question, a progress photo, or whatever's on your mind. Totally optional, and separate from anything you track privately.":
    "Un espacio compartido para todas las personas que Mickey entrena — publica un logro, una pregunta, una foto de progreso, o lo que tengas en mente. Totalmente opcional, y separado de todo lo que registras en privado.",
  "What kind of post is this?": "¿Qué tipo de publicación es esta?",
  Win: "Logro",
  Question: "Pregunta",
  "Progress photo": "Foto de progreso",
  General: "General",
  "Share something": "Comparte algo",
  "Optional if you're just posting a photo": "Opcional si solo estás publicando una foto",
  Post: "Publicar",
  "Nothing posted yet": "Aún no hay publicaciones",
  "Be the first — a win, a question, anything at all.": "Sé la primera persona — un logro, una pregunta, lo que sea.",
  "A client": "Un cliente",
  "Post photo": "Foto de publicación",
  Support: "Apoyar",
  "Add a comment": "Añadir un comentario",
  Send: "Enviar",

  // Documents
  "Documents & check-in": "Documentos y check-in",
  "Service check-in": "Check-in de servicio",
  "done this month": "hecho este mes",
  due: "pendiente",
  "A quick, honest read on how coaching's going overall — what's working, what's not.":
    "Una lectura rápida y honesta de cómo va el coaching en general — qué funciona, qué no.",
  "Review or update": "Revisar o actualizar",
  "Do it now": "Hazlo ahora",
  "Minor Consent & Intake Addendum": "Consentimiento de Menor y Anexo de Admisión",
  "signed {date}": "firmado el {date}",
  "Required alongside your child's standard intake.": "Requerido junto con la admisión estándar de tu hijo/a.",
  "Fill it out": "Completarlo",
  "read {date}": "leído el {date}",
  "Signed by {name} on {date}": "Firmado por {name} el {date}",
  "I have read this": "He leído esto",
  "Mark as read": "Marcar como leído",

  // Tip
  "Support the work": "Apoyar el trabajo",
  "This is completely optional and never expected — your sessions are never contingent on it. If you'd ever like to send something as thanks, here's where.":
    "Esto es completamente opcional y nunca se espera — tus sesiones nunca dependen de esto. Si alguna vez quieres enviar algo como agradecimiento, aquí es donde.",
  "Ways to send a tip": "Formas de enviar una propina",

  // Payment plan
  "Switch between monthly and pay-as-you-go any time. A fee already charged stays owed either way. Switching from monthly to pay-as-you-go forfeits any free cancellation beyond pay-as-you-go's smaller allotment and moves you to the higher fee right away — read the terms below before confirming.":
    "Cambia entre mensual y pago por sesión en cualquier momento. Un cargo ya generado permanece pendiente de cualquier forma. Cambiar de mensual a pago por sesión hace que pierdas cualquier cancelación gratuita más allá del cupo menor de pago por sesión y te mueve a la tarifa más alta de inmediato — lee los términos abajo antes de confirmar.",
  "Your current plan": "Tu plan actual",
  Monthly: "Mensual",
  "Pay-as-you-go": "Pago por sesión",
  "Not set yet": "Aún no establecido",
  "current plan": "plan actual",
  "Type your full legal name to confirm": "Escribe tu nombre legal completo para confirmar",
  "I have read and agree to the {plan} terms above": "He leído y acepto los términos de {plan} anteriores",
  "Switch to {plan}": "Cambiar a {plan}",

  // Video session
  "Video sessions aren't enabled": "Las sesiones por video no están habilitadas",
  "Ask Mickey to turn on the video session add-on for your profile if you'd like to book one.":
    "Pídele a Mickey que active la opción de sesión por video para tu perfil si deseas reservar una.",
  "A {minutes}-minute video call. Propose a time and pay the ${rate} session balance via Cash App or Zelle below. Mickey confirms your timeslot once the payment comes through, and you'll get her video call link right here once it's confirmed.":
    "Una videollamada de {minutes} minutos. Propón un horario y paga el saldo de ${rate} de la sesión vía Cash App o Zelle abajo. Mickey confirma tu horario una vez que el pago se procese, y recibirás su enlace de videollamada aquí mismo una vez confirmado.",
  "Request & go to payment": "Solicitar e ir al pago",
  "Pay the ${rate} session balance": "Pagar el saldo de ${rate} de la sesión",
  "Send this once you've submitted your request above, so Mickey knows which booking it's for.":
    "Envía esto una vez que hayas enviado tu solicitud arriba, para que Mickey sepa a qué reserva corresponde.",

  // Check-in call
  "A one-time {minutes}-minute call for whatever needs extra time to sort out — getting equipment or a home setup situated, going over something in depth, or anything else a quick program note can't cover. Available whether you train in-person or virtually. Propose a time and your coach will confirm or suggest another.":
    "Una llamada única de {minutes} minutos para lo que necesite tiempo extra para resolver — organizar equipo o tu configuración en casa, profundizar en algo, o cualquier otra cosa que una nota rápida del programa no pueda cubrir. Disponible ya sea que entrenes en persona o virtualmente. Propón un horario y tu entrenadora confirmará o sugerirá otro.",
  "What do you need the call for?": "¿Para qué necesitas la llamada?",
  "e.g. setting up my home gym space, going over form on something specific":
    "ej. organizar mi espacio de gimnasio en casa, revisar la forma de algo específico",

  // Service check-in
  "How's it going?": "¿Cómo va todo?",
  "A quick monthly pulse check, separate from your daily check-ins. Honest is exactly what's useful here.":
    "Un control mensual rápido, separado de tus check-ins diarios. La honestidad es exactamente lo que es útil aquí.",
  "Overall, how satisfied are you right now?": "En general, ¿qué tan satisfecha/o estás en este momento?",
  "5 — Loving it": "5 — Me encanta",
  "4 — Good": "4 — Bien",
  "3 — Okay": "3 — Regular",
  "2 — Not great": "2 — No muy bien",
  "1 — Struggling": "1 — Batallando",
  "What's changed for you since we started working together?": "¿Qué ha cambiado para ti desde que empezamos a trabajar juntas?",
  "Physically, mentally, day-to-day — whatever comes to mind": "Físicamente, mentalmente, en el día a día — lo que se te ocurra",
  "What would make this even better for you?": "¿Qué haría esto aún mejor para ti?",
  "Anything you'd want to tell someone who's on the fence about working with a coach?":
    "¿Algo que quisieras decirle a alguien que está indecisa/o sobre trabajar con una entrenadora?",
  "I'm comfortable with Mickey sharing what I wrote above as a testimonial":
    "Estoy de acuerdo con que Mickey comparta lo que escribí arriba como testimonio",
  "She'll always check with you first on specifics like using your name or photo — this just lets her know your words here are fair game to ask about.":
    "Ella siempre te consultará primero sobre detalles como usar tu nombre o foto — esto solo le indica que puede preguntarte sobre usar tus palabras aquí.",
  "Send to my coach": "Enviar a mi entrenadora",

  // Minor consent
  "Minor's information": "Información del menor",
  Age: "Edad",
  Grade: "Grado",
  "Sport(s)": "Deporte(s)",
  "Parent / guardian information": "Información del padre/madre o tutor",
  "Relationship to minor": "Relación con el menor",
  "Preferred way to hear about progress updates": "Forma preferida de recibir actualizaciones de progreso",
  "— Choose one —": "— Elige uno —",
  Text: "Mensaje de texto",
  "In-person after sessions": "En persona después de las sesiones",
  "If different from the parent/guardian above.": "Si es diferente del padre/madre o tutor mencionado arriba.",
  Relationship: "Relación",
  "Medical information": "Información médica",
  "Primary physician / pediatrician name": "Nombre del médico principal / pediatra",
  "Physician phone": "Teléfono del médico",
  "Relevant diagnosis and current treatment (PT, bracing, rest protocol, etc.)":
    "Diagnóstico relevante y tratamiento actual (fisioterapia, uso de férulas, protocolo de reposo, etc.)",
  "Other medical conditions, medications, or allergies": "Otras condiciones médicas, medicamentos, o alergias",
  "Athletic training clearance status": "Estado de autorización de entrenamiento deportivo",
  Consent: "Consentimiento",
  "Parent/guardian signature — type your full legal name": "Firma del padre/madre o tutor — escribe tu nombre legal completo",
  "I have read and agree to the consent above": "He leído y acepto el consentimiento anterior",
  "Update & re-sign": "Actualizar y volver a firmar",
  "Sign & submit": "Firmar y enviar",

  // Intake
  "A little about you": "Un poco sobre ti",
  'Nothing here is a test, and there\'s no wrong way to answer any of it. This helps me know you more fully — your body, your history, your life — beyond what we\'ve already covered together. Take your time, answer as honestly as you can, and don\'t worry about getting it "right." Update it any time something changes.':
    'Nada de esto es una prueba, y no hay una forma incorrecta de responder. Esto me ayuda a conocerte más plenamente — tu cuerpo, tu historia, tu vida — más allá de lo que ya hemos hablado juntas. Tómate tu tiempo, responde con la mayor honestidad posible, y no te preocupes por hacerlo "correctamente." Actualízalo cuando algo cambie.',
  You: "Tú",
  "What brought you to MeFirstFitness": "Qué te trajo a MeFirstFitness",
  "What would make this feel worthwhile a year from now": "Qué haría que esto valiera la pena dentro de un año",
  "Your body right now": "Tu cuerpo en este momento",
  "How would you describe your current fitness level?": "¿Cómo describirías tu nivel de condición física actual?",
  "Complete beginner": "Principiante total",
  "Some experience": "Algo de experiencia",
  "Moderately active": "Moderadamente activa/o",
  "Previously very active": "Muy activa/o anteriormente",
  "Athlete / competitive": "Atleta / competitiva/o",
  "Current satisfaction with how your body feels (1 = very dissatisfied, 10 = completely at ease)":
    "Satisfacción actual con cómo se siente tu cuerpo (1 = muy insatisfecha/o, 10 = completamente cómoda/o)",
  "Areas of your body that feel strong or capable": "Áreas de tu cuerpo que sientes fuertes o capaces",
  "Any injuries, surgeries, or physical limitations Mickey should know about":
    "Cualquier lesión, cirugía, o limitación física que Mickey debería saber",
  "Balance & falls": "Equilibrio y caídas",
  "A fall in the past year": "Una caída en el último año",
  "A near-fall / stumble": "Un casi-caída / tropiezo",
  "Some fear of falling": "Algo de miedo a caerse",
  "If you checked one of those, tell me a little about what happened": "Si marcaste alguna de esas, cuéntame un poco qué pasó",
  "Bones, joints & chronic conditions": "Huesos, articulaciones y condiciones crónicas",
  "Osteoporosis/osteopenia": "Osteoporosis/osteopenia",
  "A joint replacement": "Un reemplazo articular",
  Arthritis: "Artritis",
  Hypermobility: "Hipermovilidad",
  "POTS/dysautonomia": "POTS/disautonomía",
  "Autoimmune condition": "Condición autoinmune",
  "Anything you'd add — which condition or joint, and how it is now": "Algo que quieras añadir — qué condición o articulación, y cómo está ahora",
  "General health history": "Historial general de salud",
  "Check all that apply:": "Marca todo lo que aplique:",
  "Heart condition": "Condición cardíaca",
  "High blood pressure": "Presión arterial alta",
  Diabetes: "Diabetes",
  Asthma: "Asma",
  "Thyroid condition": "Condición de tiroides",
  "Joint issues": "Problemas articulares",
  "Anxiety / depression": "Ansiedad / depresión",
  "Eating disorder history": "Historial de trastorno alimenticio",
  "Pregnancy / postpartum": "Embarazo / posparto",
  "Medications & your doctor": "Medicamentos y tu médico",
  "Medications worth knowing about (blood pressure, blood thinners, etc.)":
    "Medicamentos que valga la pena mencionar (presión arterial, anticoagulantes, etc.)",
  "Your doctor's name, if you'd like me to be able to reach them": "El nombre de tu médico, si te gustaría que pudiera contactarlo",
  "Medical clearance to train": "Autorización médica para entrenar",
  "I've already gotten clearance to train": "Ya obtuve autorización para entrenar",
  "I'm still working on that": "Todavía estoy en eso",
  "I haven't needed to": "No lo he necesitado",
  "Day to day": "Día a día",
  "I live alone": "Vivo sola/o",
  "I still drive myself everywhere": "Todavía manejo sola/o a todas partes",
  "Stairs are part of my daily life": "Las escaleras son parte de mi vida diaria",
  "Anything that feels harder these days than it used to": "Algo que se sienta más difícil ahora que antes",
  "Where pain lives right now": "Dónde vive el dolor en este momento",
  "My goal from day one is training around pain, never through it. Pain is information for me, not something for you to push through.":
    "Mi objetivo desde el primer día es entrenar alrededor del dolor, nunca a través de él. El dolor es información para mí, no algo que debas superar a la fuerza.",
  "Where you feel pain right now, in your own words": "Dónde sientes dolor en este momento, en tus propias palabras",
  "How long this has been going on": "Cuánto tiempo lleva pasando esto",
  "What tends to make it better": "Qué tiende a mejorarlo",
  "What tends to make it worse": "Qué tiende a empeorarlo",
  "What kind of pain, if any": "Qué tipo de dolor, si acaso",
  Sharp: "Agudo",
  "Dull/achy": "Sordo/adolorido",
  Burning: "Ardiente",
  "Tingling/numb": "Hormigueo/entumecido",
  Stiff: "Rígido",
  "Right now, on a scale of 1–10": "En este momento, en una escala del 1 al 10",
  "In your own words, what do you most want to change or feel differently about?":
    "En tus propias palabras, ¿qué es lo que más quieres cambiar o sentir diferente?",
  "What does success look like to you 3 months from now?": "¿Cómo se ve el éxito para ti dentro de 3 meses?",
  "What has held you back from reaching your goals before?": "¿Qué te ha detenido de alcanzar tus metas antes?",
  "Goal importance (1 = not very important, 10 = top priority)": "Importancia de la meta (1 = no muy importante, 10 = máxima prioridad)",
  "Confidence to change (1 = not confident, 10 = fully ready)": "Confianza para cambiar (1 = nada confiada/o, 10 = completamente lista/o)",
  "Your relationship with food right now": "Tu relación con la comida en este momento",
  "Comfortable": "Cómoda/o",
  Complicated: "Complicada",
  "Actively working on it": "Trabajando activamente en ello",
  "Rather not say": "Prefiero no decir",
  "Anything about food you'd want me to know": "Algo sobre la comida que quisieras que supiera",
  "Foods you love that you'd never want to give up": "Comidas que amas y nunca querrías dejar",
  "Foods that feel scary, forbidden, or guilt-inducing": "Comidas que se sienten aterradoras, prohibidas, o que provocan culpa",
  "Have you ever been on a structured diet or weight loss program?": "¿Alguna vez has seguido una dieta estructurada o un programa de pérdida de peso?",
  Never: "Nunca",
  "Once or twice": "Una o dos veces",
  "Many times": "Muchas veces",
  "Currently on one": "Actualmente en una",
  "How much does food stress affect your daily mood? (1 = not at all, 10 = significantly every day)":
    "¿Cuánto afecta el estrés por la comida tu estado de ánimo diario? (1 = nada, 10 = significativamente todos los días)",
  Lifestyle: "Estilo de vida",
  "Who or what supports you on this journey": "Quién o qué te apoya en este camino",
  "What's the biggest competing demand on your time": "Cuál es la mayor demanda que compite por tu tiempo",
  "Average sleep per night": "Promedio de sueño por noche",
  "How long have you slept this way?": "¿Cuánto tiempo has dormido así?",
  "Main sources of stress in your life right now": "Principales fuentes de estrés en tu vida en este momento",
  "How do you typically cope with stress?": "¿Cómo sueles manejar el estrés?",
  "How you like to be coached": "Cómo te gusta que te entrenen",
  "How do you like to be coached during a session?": "¿Cómo te gusta que te entrenen durante una sesión?",
  "Lots of encouragement": "Mucho ánimo",
  "Push me / challenge me": "Empújame / retame",
  "Quiet and focused": "Tranquila y enfocada",
  "Flexible — read my mood": "Flexible — lee mi estado de ánimo",
  "How do you prefer feedback in the moment?": "¿Cómo prefieres recibir retroalimentación en el momento?",
  "Direct and honest": "Directa y honesta",
  "Mix of both": "Una mezcla de ambas",
  "Gentle and encouraging": "Suave y alentadora",
  "Mostly positive, correct only big issues": "Mayormente positiva, corrige solo los problemas grandes",
  "Best way to reach you between sessions?": "¿Cuál es la mejor forma de contactarte entre sesiones?",
  Call: "Llamada",
  "I'll reach out if needed": "Yo te contactaré si es necesario",
  "How often would you like check-ins between sessions?": "¿Con qué frecuencia te gustaría tener check-ins entre sesiones?",
  Weekly: "Semanalmente",
  "Every session only": "Solo en cada sesión",
  "Only if I reach out": "Solo si yo te contacto",
  "Not at all, just session time": "Nada, solo el tiempo de sesión",
  "What kind of accountability helps you most?": "¿Qué tipo de responsabilidad/seguimiento te ayuda más?",
  "Regular check-ins from Mickey": "Check-ins regulares de Mickey",
  "Tracking my own progress": "Dar seguimiento a mi propio progreso",
  "Scheduled sessions are enough": "Las sesiones programadas son suficientes",
  "Friendly reminders / nudges": "Recordatorios amistosos",
  "Anything that has NOT worked for you with past coaches or trainers": "Algo que NO te haya funcionado con entrenadores anteriores",
  "Is there anything else you'd like Mickey to know?": "¿Hay algo más que te gustaría que Mickey supiera?",
  "How did you hear about MeFirstFitness?": "¿Cómo te enteraste de MeFirstFitness?",
  "Friend / family referral": "Referencia de amigo/familia",
  "Social media": "Redes sociales",
  Flyer: "Volante",
  Google: "Google",
  "Update my answers": "Actualizar mis respuestas",
  Submit: "Enviar",

  // Push notifications
  Notifications: "Notificaciones",
  "Get an instant alert on this device for session reminders and other updates — on top of, not instead of, email.":
    "Recibe una alerta al instante en este dispositivo para recordatorios de sesión y otras actualizaciones — además del correo, no en lugar de él.",
  "🔔 Notifications on": "🔔 Notificaciones activadas",
  "Turn off": "Desactivar",
  "Turn on notifications": "Activar notificaciones",
  "Notifications aren't supported on this browser/device.":
    "Las notificaciones no son compatibles con este navegador/dispositivo.",
  "Notifications are blocked for this site -- check your browser or device settings to turn them back on.":
    "Las notificaciones están bloqueadas para este sitio — revisa la configuración de tu navegador o dispositivo para volver a activarlas.",
  "Couldn't turn on notifications.": "No se pudieron activar las notificaciones.",
  "Couldn't turn off notifications.": "No se pudieron desactivar las notificaciones.",

  // Notification preferences
  "What you get notified about": "De qué quieres recibir notificaciones",
  "Turn any of these off if you don't want them -- session reminders and emergency messages are never optional.":
    "Desactiva las que no quieras — los recordatorios de sesión y los mensajes de emergencia nunca son opcionales.",
  "Announcements from Mickey": "Anuncios de Mickey",
  "Announcements from Mickey ({count})": "Anuncios de Mickey ({count})",
  "Streak celebrations": "Celebraciones de rachas",
  "Reminders to track": "Recordatorios para registrar",
  "Session reminders": "Recordatorios de sesión",
  "Emergency messages from Mickey": "Mensajes de emergencia de Mickey",
  "Always on": "Siempre activado",

  // Color scheme picker
  "Color scheme": "Esquema de color",
  "Pick the accent color you see throughout the app -- just for your own view.":
    "Elige el color de acento que ves en toda la aplicación — solo para tu propia vista.",
  Rose: "Rosa",
  Ocean: "Océano",
  Slate: "Pizarra",
  Amber: "Ámbar",
  "Notifications, how the app looks, and your data.":
    "Notificaciones, cómo se ve la aplicación y tus datos.",
  "Edit your info →": "Editar mi información →",
  "Notifications, color scheme, download my data →":
    "Notificaciones, esquema de color, descargar mis datos →",

  // Classes & workshops
  "Classes & Workshops": "Clases y talleres",
  Workshop: "Taller",
  "Group class": "Clase grupal",
  "View class format →": "Ver formato de la clase →",
  "✓ You're on the list — Mickey will reach out.":
    "✓ Estás en la lista — Mickey se pondrá en contacto.",
  "I'm interested": "Me interesa",
};
