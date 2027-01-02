// DRAFTS. Not legal advice. A lawyer needs to review these before RoomFolk launches,
// and every [bracketed] detail needs filling in. Keep them in step with what the app does.

type LegalPage = {
  id: string;
  title: string;
  sections: { heading: string; text?: string[]; list?: string[] }[];
};

const contact = "[SUPPORT EMAIL, TO BE ADDED]";
const operator = "Richard Walter Gordon Jr";

export const legalPages: LegalPage[] = [
  {
    id: "terms",
    title: "Terms of Service",
    sections: [
      {
        heading: "1. About RoomFolk",
        text: [
          `RoomFolk is run by ${operator}, in South Carolina, United States. These terms apply when you create an account or use RoomFolk. Last updated: [DATE].`,
        ],
      },
      {
        heading: "2. Who can use it",
        text: [
          "You must be at least 18 years old. Keep your password private. You are responsible for what happens on your account.",
        ],
      },
      {
        heading: "3. Your content",
        text: [
          "You keep ownership of the photos and text you post. You give RoomFolk permission to store, resize and show them so the service can work. That permission ends when you delete the content or your account, except for backup copies that have not yet expired.",
          "Post only photos you took or have permission to use. If other people can be recognised in a photo, make sure they agree to it.",
        ],
      },
      {
        heading: "4. What is not allowed",
        list: [
          "Illegal, hateful, sexual, violent or harassing content.",
          "Someone else's work without their permission.",
          "Private information about yourself or others, such as a home address.",
          "Spam, misleading product tags, or links to harmful websites.",
          "Trying to get around RoomFolk's security, or collecting other people's data.",
        ],
      },
      {
        heading: "5. Reports, blocks and removals",
        text: [
          "You can report a room or comment, or block the person who posted it. We review reports and may hide content, or suspend or close accounts, that break these terms. While an account is suspended, its owner can sign in and see why, but can't post, comment, like, follow or upload, and other people can't see its profile, rooms or comments. The owner can still delete the account. A suspension can be lifted, and it deletes nothing by itself. If you think we made a mistake, write to " +
            contact +
            ".",
        ],
      },
      {
        heading: "6. Copyright complaints",
        text: [
          `If someone has posted your work without permission, write to ${contact} with a link or the room title, proof that the work is yours, and your contact details. [LAWYER: ADD FORMAL COPYRIGHT NOTICE PROCEDURE AND AGENT, IF REQUIRED.]`,
        ],
      },
      {
        heading: "7. Shopping links",
        text: [
          "Furniture tags are added by creators and link to other companies' websites. RoomFolk does not sell these products. Prices, stock, delivery, returns and quality are between you and the retailer. See the Affiliate Disclosure for how RoomFolk may earn money from links.",
        ],
      },
      {
        heading: "8. Ending your account",
        text: [
          "You can delete your account at any time in My Profile.",
        ],
      },
      {
        heading: "9. Responsibility and disputes",
        text: [
          "RoomFolk is provided as it is, and may change or be unavailable at times. [LAWYER: ADD WARRANTY DISCLAIMER, LIMIT OF LIABILITY, GOVERNING LAW AND DISPUTE TERMS. ROOMFOLK IS RUN FROM SOUTH CAROLINA.]",
        ],
      },
      {
        heading: "10. Changes and contact",
        text: [
          `If we change these terms in an important way, we will tell you before the change applies. Questions: ${contact}.`,
        ],
      },
    ],
  },
  {
    id: "privacy",
    title: "Privacy Policy",
    sections: [
      {
        heading: "1. Who we are",
        text: [
          `RoomFolk is run by ${operator}, in South Carolina, United States. Contact: ${contact}. Last updated: [DATE].`,
        ],
      },
      {
        heading: "2. What we collect",
        list: [
          "Account: your email address, your password, and when you confirmed your age and accepted the terms. Our sign-in provider stores the password in scrambled (hashed) form, so we can't read it.",
          "Profile: your username, biography and, if you add one, your profile picture.",
          "Rooms: photos, titles, categories, and furniture tags with retailer names and links.",
          "Activity: rooms you save or like, creators you follow, and comments you write. We also store when you last looked at your notifications.",
          "Safety: any suspension of your account and its reason, the people you block, and any reports you send.",
          "Technical: our providers keep logs that can include your IP address, browser type and the time of each request.",
        ],
      },
      {
        heading: "3. Photo location details",
        text: [
          "Phones can hide location and camera details inside a photo. RoomFolk removes these in your browser before the photo is uploaded. What the picture itself shows is not changed, so check for addresses, letters, screens and family photos before you post.",
        ],
      },
      {
        heading: "4. Who can see what",
        list: [
          "Published rooms, their tags, your username and your biography can be seen by people signed in to RoomFolk.",
          "Your profile picture can be seen by people signed in to RoomFolk, except anyone you have blocked or who has blocked you. When you change or remove it, the old picture is deleted.",
          "Your comments can be seen by people who can see the room. If you edit a comment, it is marked as edited. What you save is visible only to you in the app. People can see how many likes a room has, but not who liked it.",
          "When you follow a creator, that creator can see that you follow them. Other people can't see who you follow or who follows you.",
          "Unpublished rooms can be seen only by you in the app. People who run RoomFolk's systems can access stored data when needed to operate or secure the service.",
          "Reports can be seen only by RoomFolk admins, including who sent them. Admins can also see the photos of a reported room, even if it is later unpublished, and earlier wording of a reported comment.",
          "Your email address is not shown to other users.",
        ],
      },
      {
        heading: "5. How we use it",
        text: [
          "We use this information to run RoomFolk, keep it secure, review reports and answer you. We do not sell your personal information. RoomFolk does not currently use advertising or analytics trackers. We will update this policy before that changes.",
        ],
      },
      {
        heading: "6. Companies that help us",
        text: [
          "Supabase provides our database, sign-in and photo storage, in [SUPABASE REGION]. [HOSTING PROVIDER] hosts the website. They handle data on our behalf.",
          "When you follow a shopping link, the retailer and any affiliate network get information directly from your browser, under their own privacy policies.",
        ],
      },
      {
        heading: "7. Storage in your browser",
        text: [
          "RoomFolk saves your sign-in in your browser's local storage so you stay signed in. Signing out removes it.",
        ],
      },
      {
        heading: "8. Keeping and deleting data",
        text: [
          "We keep your information while you have an account. You can delete your account in My Profile. This deletes your profile, profile picture, rooms, photos, tags, comments, saved rooms, likes, follows and blocks from the live service. Backup copies expire within [BACKUP PERIOD].",
          "You can edit or delete a room in My Rooms. Deleting a room also deletes its photos, tags, comments and likes. If someone has reported the room, we keep the reported photos until an admin has reviewed the report, and remove them the next time you open My Rooms after that.",
          "If you edit a comment, we keep its earlier wording so an edit can't hide something from a report. It is deleted when the comment is deleted, except for any copy already in a report.",
          "Reports are kept after an account is deleted so we can deal with abuse. The link to the deleted account is removed, but the reported room's title or comment and the report's text stay for [REPORT RETENTION PERIOD].",
        ],
      },
      {
        heading: "9. Your rights",
        text: [
          `Depending on where you live, you may have the right to see, correct, copy or delete your information, or to object to how it is used. Write to ${contact}. [LAWYER: ADD THE STATE, UK OR EU SECTIONS THAT APPLY, INCLUDING LEGAL BASES AND INTERNATIONAL TRANSFERS.]`,
        ],
      },
      {
        heading: "10. Children",
        text: [
          "RoomFolk is not for anyone under 18. If you believe someone under 18 has an account, contact us and we will remove it.",
        ],
      },
      {
        heading: "11. Changes",
        text: [
          "If we change this policy in an important way, we will tell you before the change applies.",
        ],
      },
    ],
  },
  {
    id: "affiliate-disclosure",
    title: "Affiliate Disclosure",
    sections: [
      {
        heading: "How RoomFolk may earn money",
        text: [
          "Some shopping links on RoomFolk may be affiliate links. If you buy something after following one, RoomFolk may earn a commission from the retailer. [CONFIRM BEFORE LAUNCH: NO AFFILIATE PROGRAM HAS BEEN JOINED YET.]",
          "[CONFIRM WITH EACH PROGRAM: this does not change the price you pay.]",
        ],
      },
      {
        heading: "Who chooses the products",
        text: [
          "Creators choose which furniture to tag. A tag is not a recommendation or guarantee from RoomFolk.",
          "Creators who were paid, or given a product for free, must say so clearly in the room itself.",
        ],
      },
      {
        heading: "Program statements",
        text: [
          "[ADD THE EXACT WORDING EACH AFFILIATE PROGRAM REQUIRES, SUCH AS THE AMAZON ASSOCIATES STATEMENT, ONCE ROOMFOLK IS ACCEPTED.]",
          "[LAWYER: A SHORT DISCLOSURE IS ALSO NEEDED NEXT TO THE LINKS THEMSELVES, NOT ONLY ON THIS PAGE.]",
        ],
      },
      {
        heading: "Questions",
        text: [`Write to ${contact}.`],
      },
    ],
  },
];
