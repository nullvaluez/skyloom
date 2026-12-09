// One opt-in aerosol profile for the view and aerial tables, the CPU
// irradiance calculation, and the distant-Earth continuation at cruise.
export const PHOTO_MEDIUM=Object.freeze({
  rayleigh:1,turbidity:.96,mieG:.84,ozone:1,groundAlbedo:.16,
  boundary:Object.freeze({extinction:.014,heightKm:.72,g:.955,fraction:.62}),
});
