// Synchronisation des emplois du temps des salles depuis un flux ICS (ADE).
// La config vit dans la collection singleton `room_sync_config`, le résultat
// dans `rooms` (un enregistrement par salle, champ `edt`).

const CONFIG_COLLECTION = "room_sync_config"
const ROOMS_COLLECTION = "rooms"
// Deux cours séparés d'au plus 15 min sont fusionnés : la salle reste occupée.
const MERGE_GAP_MINUTES = 15
// On garde aujourd'hui + 3 jours, pour rester juste si la synchro tombe.
const DAYS_AHEAD = 3

// ---------------------------------------------------------------- Dates

function pad(n) {
  return (n < 10 ? "0" : "") + n
}

function formatDay(d) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

// Dernier dimanche du mois (month 0-based), à 01:00 UTC : heure des
// changements d'heure européens.
function lastSundayUtc(year, month) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0))
  return Date.UTC(year, month, lastDay.getUTCDate() - lastDay.getUTCDay(), 1, 0)
}

// Décalage Europe/Paris en minutes : +120 en heure d'été, +60 sinon.
// Calcul explicite plutôt que toLocale*({ timeZone }) dont le support
// dépend du moteur JS.
function parisOffsetMinutes(utcMs) {
  const year = new Date(utcMs).getUTCFullYear()
  return utcMs >= lastSundayUtc(year, 2) && utcMs < lastSundayUtc(year, 9) ? 120 : 60
}

function toParis(utcMs) {
  const d = new Date(utcMs + parisOffsetMinutes(utcMs) * 60000)
  return { day: formatDay(d), hour: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }
}

function addDays(day, n) {
  const [y, m, d] = day.split("-").map(Number)
  return formatDay(new Date(Date.UTC(y, m - 1, d + n)))
}

function toMinutes(hour) {
  const [h, m] = hour.split(":").map(Number)
  return h * 60 + m
}

// Convertit une propriété DTSTART/DTEND en { day, hour } heure de Paris.
// - `…Z`                 : UTC, converti ;
// - TZID=… ou flottante  : déjà en heure locale (Paris), pris tel quel ;
// - VALUE=DATE           : journée entière -> null (ignorée).
function parseIcsDate(prop) {
  if (!prop || /(^|;)VALUE=DATE($|;)/i.test(prop.params)) return null

  const m = prop.value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/)
  if (!m) return null
  const [, year, month, day, hour, min, , utc] = m

  if (utc) {
    return toParis(Date.UTC(+year, +month - 1, +day, +hour, +min))
  }
  return { day: `${year}-${month}-${day}`, hour: `${hour}:${min}` }
}

// ---------------------------------------------------------------- ICS

function unescapeText(value) {
  return value.replace(/\\([\\,;nN])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c))
}

// LOCATION est un texte unique : ADE y sépare les salles par des virgules
// (échappées en `\,`). On décode puis on découpe.
function splitLocations(value) {
  return unescapeText(value).split(/[,\n]/)
}

// "NAME;PARAM=x;PARAM2=\"a:b\":value" -> { name, params, value }
function parseContentLine(line) {
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === "\"") inQuotes = !inQuotes
    else if (c === ":" && !inQuotes) {
      const head = line.slice(0, i)
      const sep = head.indexOf(";")
      return {
        name: (sep === -1 ? head : head.slice(0, sep)).toUpperCase(),
        params: sep === -1 ? "" : head.slice(sep + 1),
        value: line.slice(i + 1),
      }
    }
  }
  return null
}

function parseEvents(raw) {
  const lines = raw.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)
  const events = []
  let current = null

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      current = {}
    } else if (line === "END:VEVENT") {
      if (current) events.push(current)
      current = null
    } else if (current) {
      const prop = parseContentLine(line)
      if (prop && !current[prop.name]) current[prop.name] = prop
    }
  }
  return events
}

function normalizeRoom(name) {
  return String(name).trim().replace(/\s+/g, " ").toUpperCase()
}

// ---------------------------------------------------------------- Créneaux

function mergeCourses(courses) {
  const sorted = courses.slice().sort((a, b) => (a.day + a.startHour).localeCompare(b.day + b.startHour))
  const merged = []
  for (const course of sorted) {
    const last = merged[merged.length - 1]
    if (last && last.day === course.day
        && toMinutes(last.endHour) + MERGE_GAP_MINUTES >= toMinutes(course.startHour)) {
      if (course.endHour > last.endHour) last.endHour = course.endHour
    } else {
      merged.push({ day: course.day, startHour: course.startHour, endHour: course.endHour })
    }
  }
  return merged
}

// ---------------------------------------------------------------- Synchro

function readConfig(config) {
  const url = config.getString("ics_url")
  if (!url) throw new Error("ics_url manquant dans room_sync_config")

  let names
  try {
    names = JSON.parse(config.getString("room_names"))
  } catch (_) {
    names = null
  }
  if (!Array.isArray(names) || names.some((n) => typeof n !== "string" || !n.trim())) {
    throw new Error("room_names doit être un tableau JSON de noms de salles")
  }

  // Nom affiché = tel que configuré ; clé de comparaison = normalisée.
  const rooms = {}
  for (const name of names) {
    const key = normalizeRoom(name)
    if (!rooms[key]) rooms[key] = name.trim()
  }
  return { url, rooms }
}

function fetchIcs(url) {
  let res
  try {
    res = $http.send({
      url: url,
      method: "GET",
      headers: { "User-Agent": "PocketBase-Sync/1.0" },
      timeout: 30,
    })
  } catch (err) {
    $app.logger().error(`[sync_rooms] Requête ICS échouée : ${err}`)
    throw new Error("Impossible de joindre le serveur ICS")
  }

  if (!res || res.statusCode !== 200) {
    throw new Error(`Erreur serveur ICS : code ${res ? res.statusCode : "inconnu"}`)
  }

  const raw = toString(res.body)
  if (!raw.includes("BEGIN:VCALENDAR")) {
    throw new Error("Fichier ICS invalide (BEGIN:VCALENDAR manquant)")
  }
  return raw
}

function buildSchedules(events, rooms) {
  const today = toParis(Date.now()).day
  const lastDay = addDays(today, DAYS_AHEAD)

  const schedules = {}
  for (const key of Object.keys(rooms)) schedules[key] = []
  let skippedAllDay = 0

  for (const event of events) {
    if (!event.LOCATION) continue

    const start = parseIcsDate(event.DTSTART)
    const end = parseIcsDate(event.DTEND)
    if (!start || !end) {
      skippedAllDay++
      continue
    }
    if (start.day < today || start.day > lastDay) continue

    // Cours qui déborde sur le lendemain : borné à la fin de la journée.
    const endHour = end.day > start.day ? "23:59" : end.hour

    for (const location of splitLocations(event.LOCATION.value)) {
      const key = normalizeRoom(location)
      if (schedules[key]) {
        schedules[key].push({ day: start.day, startHour: start.hour, endHour: endHour })
      }
    }
  }

  for (const key of Object.keys(schedules)) schedules[key] = mergeCourses(schedules[key])
  return { schedules, skippedAllDay }
}

function saveSchedules(rooms, schedules) {
  const collection = $app.findCollectionByNameOrId(ROOMS_COLLECTION)
  const existingRecords = $app.findAllRecords(ROOMS_COLLECTION)
  let changed = 0

  $app.runInTransaction((txApp) => {
    for (const record of existingRecords) {
      if (!rooms[normalizeRoom(record.getString("name"))]) {
        txApp.delete(record)
        changed++
      }
    }

    for (const key of Object.keys(rooms)) {
      const schedule = schedules[key]
      const checksum = $security.md5(JSON.stringify(schedule))
      const existing = existingRecords.find((r) => normalizeRoom(r.getString("name")) === key)

      if (!existing) {
        const room = new Record(collection)
        room.set("name", rooms[key])
        room.set("edt", schedule)
        room.set("checksum", checksum)
        txApp.save(room)
        changed++
      } else if (existing.getString("checksum") !== checksum || existing.getString("name") !== rooms[key]) {
        existing.set("name", rooms[key])
        existing.set("edt", schedule)
        existing.set("checksum", checksum)
        txApp.save(existing)
        changed++
      }
    }
  })

  return changed
}

function recordStatus(config, status, message) {
  try {
    const now = new Date().toISOString()
    config.set("last_sync_at", now)
    config.set("last_sync_status", status)
    config.set("last_sync_message", message)
    if (status === "success") config.set("last_success_at", now)
    // Sans validation : le statut doit s'écrire même si la config est invalide.
    $app.saveNoValidate(config)
  } catch (err) {
    $app.logger().error(`[sync_rooms] Impossible d'enregistrer le statut : ${err}`)
  }
}

function syncAllRooms() {
  const configs = $app.findAllRecords(CONFIG_COLLECTION)
  if (configs.length === 0) {
    const message = `Configuration manquante dans ${CONFIG_COLLECTION}`
    $app.logger().error(`[sync_rooms] ${message}`)
    return { status: "error", message: message }
  }
  const config = configs[0]

  try {
    const { url, rooms } = readConfig(config)
    const events = parseEvents(fetchIcs(url))

    // Un flux sans aucun événement est suspect (mauvaise ressource, panne
    // ADE) : on n'écrase pas les emplois du temps existants.
    if (events.length === 0) {
      throw new Error("Le flux ICS ne contient aucun événement : synchro ignorée")
    }

    const { schedules, skippedAllDay } = buildSchedules(events, rooms)
    const changed = saveSchedules(rooms, schedules)
    const slots = Object.keys(schedules).reduce((n, k) => n + schedules[k].length, 0)

    let message = `${events.length} événements lus, ${slots} créneaux, ${changed} salle(s) modifiée(s)`
    if (skippedAllDay > 0) message += `, ${skippedAllDay} événement(s) sans horaire ignoré(s)`

    recordStatus(config, "success", message)
    return { status: "success", message: message, parsed_rooms: Object.keys(rooms).length }
  } catch (err) {
    const message = String(err && err.message ? err.message : err)
    $app.logger().error(`[sync_rooms] ${message}`)
    recordStatus(config, "error", message)
    return { status: "error", message: message }
  }
}

module.exports = { 
  syncAllRooms,
  // Export pour les tests unitaires
  buildSchedules,
  mergeCourses,
  normalizeRoom,
  parisOffsetMinutes,
  parseEvents,
  parseIcsDate,
  readConfig,
  splitLocations,
  toParis,
}
