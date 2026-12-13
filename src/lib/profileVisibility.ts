export type ProfileVisibility = {
  avatar: string | null;
  avatarPublic: boolean;
  homeArea: string | null;
  homeAreaPublic: boolean;
  pronouns: string | null;
  pronounsPublic: boolean;
  gender: string | null;
  genderPublic: boolean;
  hobbies: string | null;
  hobbiesPublic: boolean;
  bio: string | null;
  bioPublic: boolean;
};

export function publicProfileDetails(profile: ProfileVisibility) {
  return {
    avatar: profile.avatarPublic ? profile.avatar : null,
    homeArea: profile.homeAreaPublic ? profile.homeArea : null,
    pronouns: profile.pronounsPublic ? profile.pronouns : null,
    gender: profile.genderPublic ? profile.gender : null,
    hobbies: profile.hobbiesPublic ? profile.hobbies : null,
    bio: profile.bioPublic ? profile.bio : null,
  };
}
