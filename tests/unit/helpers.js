import { vi } from "vitest"

export function stubPocketBaseErrors() {
  class ApiError extends Error {
    constructor(message, data) {
      super(message)
      this.data = data
    }
  }


  vi.stubGlobal("BadRequestError", class extends ApiError { status = 400 })
  vi.stubGlobal("UnauthorizedError", class extends ApiError { status = 401 })
  vi.stubGlobal("ForbiddenError", class extends ApiError { status = 403 })
  vi.stubGlobal("ValidationError", class {
    constructor(code, message) {
      this.code = code
      this.message = message
    }
  })
}

export function erreur(action) {
  
  try {
    action()
  } catch (err) {
    return err
  }
  throw new Error("Une erreur était attendue")
}
