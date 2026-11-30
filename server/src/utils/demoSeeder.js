import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from '../config/environment.js';
import { User } from '../models/User.js';
import { Venue } from '../models/Venue.js';
import { Event } from '../models/Event.js';
import { Registration } from '../models/Registration.js';
import { ApprovalLog } from '../models/ApprovalLog.js';
import { Feedback } from '../models/Feedback.js';
import { Notification } from '../models/Notification.js';
import { ROLES, EVENT_STATUS, REGISTRATION_STATUS } from '../config/constants.js';
import { generateQRHash } from '../controllers/registrationController.js';

const seedDemoData = async () => {
  try {
    console.log('[Demo Seeder] Connecting to MongoDB...');
    await mongoose.connect(config.mongoUri, { dbName: 'EventNest' });
    console.log('[Demo Seeder] Connected to database.');

    const defaultPassword = await bcrypt.hash('DemoPass123!', 10);

    // 1. Seed Venues
    console.log('[Demo Seeder] Seeding campus venues...');
    const venuesData = [
      { name: 'Auditorium Block A', block: 'Block A', capacity: 650, amenities: ['Projector', 'Air Conditioning', 'Surround Sound', 'WiFi'] },
      { name: 'Seminar Hall Block C', block: 'Block C', capacity: 180, amenities: ['Projector', 'Air Conditioning', 'Podium', 'Smart Board'] },
      { name: 'KSAC Multi-Purpose Hall', block: 'KSAC Block', capacity: 400, amenities: ['Stage Lighting', 'Audio System', 'Acoustic Panels'] },
      { name: 'Central Audi', block: 'Central Block', capacity: 1200, amenities: ['Dual 4K Projectors', 'Balcony Seating', 'Live Streaming Rig'] },
      { name: 'Conference Room MCA', block: 'Block B', capacity: 90, amenities: ['Video Conferencing', 'Air Conditioning', 'High Speed WiFi'] }
    ];

    const venues = {};
    for (const v of venuesData) {
      let venue = await Venue.findOne({ name: v.name });
      if (!venue) {
        venue = await Venue.create(v);
      }
      venues[v.name] = venue;
    }

    // 2. Seed Users across all roles
    console.log('[Demo Seeder] Seeding demo users...');
    const usersData = [
      {
        fullName: 'Dr. Alok Verma (Dean)',
        email: 'admin.dsw@kiet.edu',
        password: defaultPassword,
        role: ROLES.ADMIN,
        department: 'Administration',
        phoneNumber: '9810012345',
        isEmailVerified: true
      },
      {
        fullName: 'Aayush Sharma (Innogeeks Lead)',
        email: 'aayush.organizer@kiet.edu',
        password: defaultPassword,
        role: ROLES.ORGANIZER,
        universityRollNo: '2100290100001',
        department: 'CSE',
        year: 4,
        section: 'A',
        phoneNumber: '9810054321',
        isEmailVerified: true
      },
      {
        fullName: 'Neha Gupta (Cultural Sec)',
        email: 'neha.organizer@kiet.edu',
        password: defaultPassword,
        role: ROLES.ORGANIZER,
        universityRollNo: '2200290130045',
        department: 'IT',
        year: 3,
        section: 'B',
        phoneNumber: '9810098765',
        isEmailVerified: true
      },
      {
        fullName: 'Pranav Maheshwari (Student)',
        email: 'pranav.student@kiet.edu',
        password: defaultPassword,
        role: ROLES.STUDENT,
        universityRollNo: '2100290100045',
        department: 'CSE',
        year: 3,
        section: 'A',
        phoneNumber: '9876543210',
        isEmailVerified: true
      },
      {
        fullName: 'Rhea Sen (Student)',
        email: 'rhea.student@kiet.edu',
        password: defaultPassword,
        role: ROLES.STUDENT,
        universityRollNo: '2300290140012',
        department: 'ECE',
        year: 2,
        section: 'C',
        phoneNumber: '9876512345',
        isEmailVerified: true
      }
    ];

    const users = {};
    for (const u of usersData) {
      let user = await User.findOne({ email: u.email });
      if (!user) {
        user = await User.create(u);
      }
      users[u.email] = user;
    }

    // 3. Seed Realistic Events across all lifecycle states
    console.log('[Demo Seeder] Seeding events across all lifecycle states...');
    const now = new Date();
    const futureDate1 = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    const futureDate2 = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const pastDate = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000);

    const eventsData = [
      {
        title: 'InnoHacks 2026: Annual 24h Hackathon',
        slug: 'innohacks-2026-hackathon',
        description: 'Join over 200 developers, designers, and creators for our flagship 24-hour hackathon. Mentors from premier tech firms will guide teams through AI, Web3, and Open Innovation tracks.',
        category: 'Hackathon',
        organizerRef: users['aayush.organizer@kiet.edu']._id,
        department: 'CSE',
        venueRef: venues['Auditorium Block A']._id,
        bannerUrl: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
        startDate: new Date(futureDate1.getTime()),
        endDate: new Date(futureDate1.getTime() + 24 * 60 * 60 * 1000),
        registrationDeadline: new Date(futureDate1.getTime() - 24 * 60 * 60 * 1000),
        maxCapacity: 120,
        registeredCount: 1,
        status: EVENT_STATUS.APPROVED,
        tags: ['Hackathon', 'AI', 'WebDev', 'Innogeeks'],
        eligibility: 'Open to all engineering & computer applications students',
        facultyCoordinatorName: 'Dr. Arun Sharma',
        facultyCoordinatorPhone: '9811122233'
      },
      {
        title: 'National Conference on Quantum Computing & AI',
        slug: 'quantum-computing-ai-conference',
        description: 'Distinguished faculty and keynote researchers present state-of-the-art developments in quantum algorithms, superconducting qubits, and machine learning frontiers.',
        category: 'Seminar',
        organizerRef: users['aayush.organizer@kiet.edu']._id,
        department: 'IT',
        venueRef: venues['Seminar Hall Block C']._id,
        bannerUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
        startDate: new Date(futureDate2.getTime()),
        endDate: new Date(futureDate2.getTime() + 6 * 60 * 60 * 1000),
        registrationDeadline: new Date(futureDate2.getTime() - 48 * 60 * 60 * 1000),
        maxCapacity: 80,
        registeredCount: 0,
        status: EVENT_STATUS.APPROVED,
        tags: ['Quantum', 'AI', 'Research', 'Conference'],
        eligibility: 'B.Tech 3rd/4th year, MCA & Faculty',
        facultyCoordinatorName: 'Dr. Meenakshi S.',
        facultyCoordinatorPhone: '9822233344'
      },
      {
        title: 'Rendezvous: Annual Inter-College Cultural Fest',
        slug: 'rendezvous-cultural-fest-2026',
        description: 'Celebrating stage performances, classical and western dance, battle of bands, and literary debate competitions across our institutional campus.',
        category: 'Cultural',
        organizerRef: users['neha.organizer@kiet.edu']._id,
        department: 'Cultural Society',
        venueRef: venues['Central Audi']._id,
        bannerUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
        startDate: new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000),
        endDate: new Date(now.getTime() + 16 * 24 * 60 * 60 * 1000),
        registrationDeadline: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
        maxCapacity: 500,
        registeredCount: 0,
        status: EVENT_STATUS.PENDING_APPROVAL,
        tags: ['Cultural', 'Music', 'Dance', 'Drama'],
        eligibility: 'All students with college ID',
        facultyCoordinatorName: 'Prof. R. K. Mittal',
        facultyCoordinatorPhone: '9833344455'
      },
      {
        title: 'Full-Stack React & Node.js Hands-on Bootcamp',
        slug: 'fullstack-react-nodejs-bootcamp',
        description: 'Comprehensive 3-day workshop building modern full-stack web applications with authentication, databases, and deployment.',
        category: 'Workshop',
        organizerRef: users['aayush.organizer@kiet.edu']._id,
        department: 'MCA',
        venueRef: venues['Conference Room MCA']._id,
        bannerUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
        startDate: new Date(pastDate.getTime() - 24 * 60 * 60 * 1000),
        endDate: new Date(pastDate.getTime()),
        registrationDeadline: new Date(pastDate.getTime() - 48 * 60 * 60 * 1000),
        maxCapacity: 60,
        registeredCount: 1,
        status: EVENT_STATUS.COMPLETED,
        tags: ['MERN', 'WebDev', 'Workshop', 'React'],
        eligibility: 'Computer Applications & CS students',
        facultyCoordinatorName: 'Dr. Vineet Sharma',
        facultyCoordinatorPhone: '9844455566'
      },
      {
        title: 'Inter-Department Cricket Championship',
        slug: 'cricket-championship-2026',
        description: 'Draft proposal for the annual inter-department tournament. Detailed match brackets pending sports faculty review.',
        category: 'Sports',
        organizerRef: users['aayush.organizer@kiet.edu']._id,
        department: 'Sports',
        venueRef: venues['KSAC Multi-Purpose Hall']._id,
        bannerUrl: 'https://images.unsplash.com/photo-1531415074868-036b1c57e3ce?auto=format&fit=crop&w=1200&q=80',
        startDate: new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000),
        endDate: new Date(now.getTime() + 25 * 24 * 60 * 60 * 1000),
        registrationDeadline: new Date(now.getTime() + 18 * 24 * 60 * 60 * 1000),
        maxCapacity: 16,
        registeredCount: 0,
        status: EVENT_STATUS.DRAFT,
        tags: ['Sports', 'Cricket', 'Tournament'],
        eligibility: 'Department teams',
        facultyCoordinatorName: 'Coach Satish',
        facultyCoordinatorPhone: '9855566677'
      }
    ];

    const seededEvents = {};
    for (const e of eventsData) {
      let event = await Event.findOne({ slug: e.slug });
      if (!event) {
        event = await Event.create(e);
      }
      seededEvents[e.slug] = event;
    }

    // 4. Seed Registrations & Digital Passes
    console.log('[Demo Seeder] Seeding registration & verified pass...');
    const innohacksEvent = seededEvents['innohacks-2026-hackathon'];
    const studentUser = users['pranav.student@kiet.edu'];

    let existingReg = await Registration.findOne({ eventId: innohacksEvent._id, studentId: studentUser._id });
    if (!existingReg) {
      const regId = new mongoose.Types.ObjectId();
      const qrHash = generateQRHash(regId.toString(), innohacksEvent._id.toString(), studentUser.universityRollNo);

      await Registration.create({
        _id: regId,
        eventId: innohacksEvent._id,
        studentId: studentUser._id,
        ticketNumber: 'KIET-26-INNOH-4210',
        qrVerificationHash: qrHash,
        status: REGISTRATION_STATUS.REGISTERED,
        registeredAt: new Date()
      });
      console.log('[Demo Seeder] Created verified pass for Pranav in InnoHacks.');
    }

    // Past completed event attendance & feedback
    const pastEvent = seededEvents['fullstack-react-nodejs-bootcamp'];
    let pastReg = await Registration.findOne({ eventId: pastEvent._id, studentId: studentUser._id });
    if (!pastReg) {
      const pastRegId = new mongoose.Types.ObjectId();
      const pastHash = generateQRHash(pastRegId.toString(), pastEvent._id.toString(), studentUser.universityRollNo);

      await Registration.create({
        _id: pastRegId,
        eventId: pastEvent._id,
        studentId: studentUser._id,
        ticketNumber: 'KIET-26-FULLS-1092',
        qrVerificationHash: pastHash,
        status: REGISTRATION_STATUS.ATTENDED,
        registeredAt: new Date(pastEvent.startDate.getTime() - 48 * 60 * 60 * 1000),
        checkedInAt: new Date(pastEvent.startDate.getTime() + 15 * 60 * 1000),
        checkedInBy: users['aayush.organizer@kiet.edu']._id
      });

      await Feedback.create({
        eventId: pastEvent._id,
        studentId: studentUser._id,
        rating: 5,
        comment: 'Outstanding workshop! The live coding sessions on JWT authentication and MongoDB schemas were exceptionally clear.',
        isAnonymous: false
      });
      console.log('[Demo Seeder] Created attended pass and 5-star feedback for Bootcamp.');
    }

    // 5. Seed Initial Notifications
    console.log('[Demo Seeder] Seeding initial notifications...');
    await Notification.create([
      {
        recipientId: studentUser._id,
        title: 'Registration Confirmed: InnoHacks 2026',
        message: 'Your entry pass for InnoHacks 2026 is ready. Access your scannable QR ticket under "My Tickets".',
        type: 'REGISTRATION',
        redirectUrl: '/student/tickets'
      },
      {
        recipientId: users['aayush.organizer@kiet.edu']._id,
        title: 'Proposal Approved: InnoHacks 2026',
        message: 'Your event proposal "InnoHacks 2026" has been approved by Dean Student Welfare and is now open for campus registrations.',
        type: 'APPROVAL',
        redirectUrl: '/organizer/events'
      }
    ]);

    console.log('\n======================================================');
    console.log('  EventNest Demonstration Seeding Completed Successfully! ');
    console.log('======================================================');
    console.log('Demo Credentials (Password for all: DemoPass123!):');
    console.log('  Admin:     admin.dsw@kiet.edu');
    console.log('  Organizer: aayush.organizer@kiet.edu');
    console.log('  Student:   pranav.student@kiet.edu');
    console.log('======================================================\n');

    process.exit(0);
  } catch (error) {
    console.error(`[Demo Seeder Error] Failed: ${error.message}`);
    process.exit(1);
  }
};

seedDemoData();
