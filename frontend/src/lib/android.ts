/** The bundled Android app uses Doory's local project storage without a Django server. */
export const ANDROID_BUILD = import.meta.env.MODE === 'android'
export const APP_NAME = ANDROID_BUILD ? 'Andoory' : 'Doory'
