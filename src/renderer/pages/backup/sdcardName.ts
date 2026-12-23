/**
 * The name to show for a picked SD card, if it has a useful one. For a whole
 * drive on Windows, browsers only give "\", without the drive letter.
 */
const sdcardName = (folderName?: string): string | undefined =>
  folderName && !/^[\\/]+$/.test(folderName) ? folderName : undefined;

export default sdcardName;
