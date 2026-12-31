#include "SpaceTestGame.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/AudioComponent.h"
#include "Sound/SoundWave.h"
#include "Engine/StaticMesh.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "InputCoreTypes.h"

namespace {
 const FString Generated=TEXT("/Game/SpaceTestGenerated/");
 const float Cm=100.f;
 FVector UEPosition(double X,double Y,double Z){return FVector(Z*Cm,X*Cm,Y*Cm);}
 FTransform SourceTransform(const TArray<TSharedPtr<FJsonValue>>& A,int32 I){
  auto N=[&](int32 K){return A[I+K]->AsNumber();};
  return FTransform(FQuat(N(5),N(3),N(4),N(6)).GetNormalized(),UEPosition(N(0),N(1),N(2)),FVector(N(9),N(7),N(8)));
 }
 FVector2D Pct(const FVector2D& P,float W,float H){return FVector2D(P.X/W,P.Y/H);}
 bool Hit(FVector2D P,float X,float Y,float W,float H){return P.X>=X&&P.X<=X+W&&P.Y>=Y&&P.Y<=Y+H;}
 FString ReadText(const TSharedPtr<FJsonObject>& O,const TCHAR* Name){FString S;O->TryGetStringField(Name,S);return S;}
 double ReadNum(const TSharedPtr<FJsonObject>& O,const TCHAR* Name,double Fallback=0){double V;return O->TryGetNumberField(Name,V)?V:Fallback;}
 bool ReadBool(const TSharedPtr<FJsonObject>& O,const TCHAR* Name){bool V=false;O->TryGetBoolField(Name,V);return V;}
}

ASpaceTestExplorer::ASpaceTestExplorer(){
 GetCapsuleComponent()->InitCapsuleSize(32.f,89.f);
 Camera=CreateDefaultSubobject<UCameraComponent>(TEXT("FirstPerson"));Camera->SetupAttachment(GetCapsuleComponent());Camera->SetRelativeLocation(FVector(0,0,78.f));Camera->bUsePawnControlRotation=true;Camera->FieldOfView=86.f;
 Lantern=CreateDefaultSubobject<UPointLightComponent>(TEXT("Lantern"));Lantern->SetupAttachment(Camera);Lantern->SetRelativeLocation(FVector(35,0,-30));Lantern->SetIntensity(2200);Lantern->SetAttenuationRadius(1800);Lantern->SetLightColor(FLinearColor(1,.82,.55));Lantern->SetVisibility(false);
 bUseControllerRotationYaw=true;GetCharacterMovement()->MaxWalkSpeed=360.f;GetCharacterMovement()->JumpZVelocity=510.f;GetCharacterMovement()->MaxStepHeight=38.f;GetCharacterMovement()->SetWalkableFloorAngle(55.f);GetCharacterMovement()->BrakingDecelerationWalking=1900.f;
}

ASpaceTestWorld::ASpaceTestWorld(){PrimaryActorTick.bCanEverTick=true;SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));}
UStaticMesh* ASpaceTestWorld::Mesh(int32 Id) const {const FString Name=FString::Printf(TEXT("SM_%d"),Id);return LoadObject<UStaticMesh>(nullptr,*(Generated+TEXT("Meshes/")+Name+TEXT(".")+Name));}
UMaterialInterface* ASpaceTestWorld::Material(const FString& Name) const{return LoadObject<UMaterialInterface>(nullptr,*(Generated+TEXT("Materials/")+Name+TEXT(".")+Name));}
UStaticMeshComponent* ASpaceTestWorld::StaticPart(int32 MeshId,const FString& MaterialName,const FTransform& T,USceneComponent* Parent,bool Collision){
 auto* M=Mesh(MeshId);if(!M){UE_LOG(LogTemp,Error,TEXT("Missing original mesh %d"),MeshId);return nullptr;}
 auto* C=NewObject<UStaticMeshComponent>(this);AddInstanceComponent(C);C->SetupAttachment(Parent?Parent:GetRootComponent());C->SetMobility(EComponentMobility::Movable);C->SetStaticMesh(M);if(auto* Mat=Material(MaterialName))C->SetMaterial(0,Mat);C->SetRelativeTransform(T);C->SetCollisionProfileName(Collision?TEXT("BlockAll"):TEXT("NoCollision"));C->RegisterComponent();return C;
}
bool ASpaceTestWorld::Setup(bool bSurface){
 bSurfaceWorld=bSurface;FString Json;
 if(!FFileHelper::LoadFileToString(Json,*(FPaths::ProjectContentDir()/TEXT("SpaceTestData/catalog.json"))) ||
  !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json),Catalog) || !Catalog.IsValid()){UE_LOG(LogTemp,Error,TEXT("Missing asset catalog; run the editor asset-preparation script"));return false;}
 const auto& S=Catalog->GetArrayField(TEXT("spawn"));SpawnPoint=UEPosition(S[0]->AsNumber(),S[1]->AsNumber()+.94,S[2]->AsNumber());
 if(bSurface){BuildTerrain();BuildModels();BuildLighting();BuildWildlife();BuildWeather();BuildAmbient(true);SetHour(Hour);Inventory.Add(TEXT("water"),1);Inventory.Add(TEXT("ration"),1);}
 else {BuildOrbit();BuildOrbitLighting();}return true;
}
void ASpaceTestWorld::BuildTerrain(){
 for(const auto& V:Catalog->GetArrayField(TEXT("terrain"))){
  auto O=V->AsObject();auto* Terrain=StaticPart((int32)O->GetNumberField(TEXT("mesh")),TEXT("M_Terrain"),FTransform::Identity,nullptr,ReadBool(O,TEXT("near")));if(Terrain){Terrain->SetMobility(EComponentMobility::Static);if(auto* D=Terrain->CreateDynamicMaterialInstance(0))WeatherMaterials.Add(D);}
 }
 const auto W=ReadNum(Catalog,TEXT("water"));auto* Water=StaticPart((int32)ReadNum(Catalog,TEXT("waterMesh")),TEXT("M_Water"),FTransform(FRotator::ZeroRotator,FVector(0,0,W*Cm),FVector(2304,2304,1)));if(Water)Water->SetCastShadow(false);
}
void ASpaceTestWorld::BuildModels(){
 ScooterRoot=NewObject<USceneComponent>(this,TEXT("ScooterRoot"));AddInstanceComponent(ScooterRoot);ScooterRoot->SetupAttachment(GetRootComponent());ScooterRoot->RegisterComponent();
 ScooterLocation=UEPosition(-206,184,103);ScooterRoot->SetWorldLocationAndRotation(ScooterLocation,FRotator(0,85.37f,0));
 TMap<int32,UMaterialInstanceDynamic*> SharedWorldMaterials;
 for(const auto& V:Catalog->GetArrayField(TEXT("batches"))){
  const auto O=V->AsObject();const auto Kind=ReadText(O,TEXT("kind"));const FString Name=ReadText(O,TEXT("name"));const auto& Ts=O->GetArrayField(TEXT("transforms"));const auto& Colors=O->GetArrayField(TEXT("colors"));
  const bool bArch=ReadBool(O,TEXT("architecture")),bPlant=ReadBool(O,TEXT("plant"));
  int32 MeshId=ReadNum(O,TEXT("visualMesh"),ReadNum(O,TEXT("mesh")));int32 MaterialId=ReadNum(O,TEXT("visualMaterial"),ReadNum(O,TEXT("material")));
  // Preserve native dense tree assets throughout the play area. Horizon trees
  // use the original detailed distant family rather than the cheap cone mesh.
  if(bPlant&&Name.Contains(TEXT("distant"))&&O->HasField(TEXT("detailMesh"))){MeshId=ReadNum(O,TEXT("detailMesh"));MaterialId=ReadNum(O,TEXT("detailMaterial"));}
  auto* M=Mesh(MeshId);if(!M)continue;
  auto* H=NewObject<UHierarchicalInstancedStaticMeshComponent>(this);AddInstanceComponent(H);H->SetupAttachment(Kind==TEXT("scooter")?ScooterRoot.Get():GetRootComponent());
  H->SetMobility(Kind==TEXT("scooter")?EComponentMobility::Movable:EComponentMobility::Static);H->SetStaticMesh(M);
  if(auto* Mat=Material(FString::Printf(TEXT("M_%d"),MaterialId))){auto*& MID=SharedWorldMaterials.FindOrAdd(MaterialId);if(!MID){MID=UMaterialInstanceDynamic::Create(Mat,this);if(MID)WeatherMaterials.Add(MID);}H->SetMaterial(0,MID?static_cast<UMaterialInterface*>(MID):Mat);}
  H->NumCustomDataFloats=3;H->SetCollisionProfileName(bArch&&!bPlant&&!Name.StartsWith(TEXT("hd-detail-"))?TEXT("BlockAll"):TEXT("NoCollision"));H->SetCullDistances(0,Name.StartsWith(TEXT("alpine-meadow-"))?8500:115000);H->RegisterComponent();
  for(int32 I=0;I+9<Ts.Num();I+=10){const int32 Instance=H->AddInstance(SourceTransform(Ts,I));const int32 CI=I/10*3;for(int32 C=0;C<3;++C)H->SetCustomDataValue(Instance,C,Colors.IsValidIndex(CI+C)?Colors[CI+C]->AsNumber():1.f,false);}H->MarkRenderStateDirty();
  InstanceComponents.Add(H);if(Kind==TEXT("pickup"))PickupMeshes.FindOrAdd(Name).Add(H);
 }
}
void ASpaceTestWorld::BuildWeather(){
 if(!Catalog->HasField(TEXT("weather")))return;
 auto Weather=Catalog->GetObjectField(TEXT("weather"));
 auto Create=[&](const TCHAR* Type,int32 Count){
  auto O=Weather->GetObjectField(Type);auto* M=Mesh(ReadNum(O,TEXT("mesh")));if(!M)return (UInstancedStaticMeshComponent*)nullptr;
  auto* C=NewObject<UInstancedStaticMeshComponent>(this);AddInstanceComponent(C);C->SetupAttachment(GetRootComponent());C->SetMobility(EComponentMobility::Movable);C->SetStaticMesh(M);C->SetMaterial(0,Material(FString::Printf(TEXT("M_%d"),(int32)ReadNum(O,TEXT("material")))));C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetCastShadow(false);C->RegisterComponent();
  for(int32 i=0;i<Count;++i)C->AddInstance(FTransform::Identity);C->SetVisibility(false);return C;
 };
 RainParticles=Create(TEXT("rain"),1500);SnowParticles=Create(TEXT("snow"),720);
 ApplyWeather();
}
void ASpaceTestWorld::CycleWeather(){if(!bSurfaceWorld)return;WeatherMode=(WeatherMode+1)%3;ApplyWeather();}
void ASpaceTestWorld::ApplyWeather(){
 for(const auto& D:WeatherMaterials)if(D){D->SetScalarParameterValue(TEXT("WeatherWet"),WeatherMode==1?1.f:0.f);D->SetScalarParameterValue(TEXT("WeatherSnow"),WeatherMode==2?1.f:0.f);}
 if(WeatherFog)WeatherFog->SetFogDensity(WeatherMode==0?.009f:WeatherMode==1?.065f:.032f);
 if(Skylight)Skylight->SetIntensity(WeatherMode==0?1.5f:WeatherMode==1?.95f:1.2f);
 if(RainParticles)RainParticles->SetVisibility(WeatherMode==1);if(SnowParticles)SnowParticles->SetVisibility(WeatherMode==2);
 SetHour(Hour);
}
void ASpaceTestWorld::TickWeather(float Dt){
 WeatherElapsed+=Dt;if(WeatherMode==0)return;
 auto* C=WeatherMode==1?RainParticles.Get():SnowParticles.Get();APawn* P=UGameplayStatics::GetPlayerPawn(this,0);if(!C||!P)return;
 const FVector Loc=P->GetActorLocation();const bool Inside=FMath::Abs(Loc.Y+21500)<420&&FMath::Abs(Loc.X-12000)<280;
 C->SetVisibility(!Inside);if(Inside)return;C->SetWorldLocation(Loc);
 FRandomStream Rand(19861);const float Speed=WeatherMode==1?1450.f:105.f;
 for(int32 i=0;i<C->GetInstanceCount();++i){const float X=Rand.FRandRange(-1700.f,1700.f),Y=Rand.FRandRange(-1700.f,1700.f),Z=FMath::Fmod(Rand.FRandRange(0,2800.f)+2800.f-FMath::Fmod(WeatherElapsed*Speed,2800.f),2800.f)-400.f;
  const FVector Pos(X+FMath::Sin(WeatherElapsed+i)*30,Y+Z*.14f,Z);
  C->UpdateInstanceTransform(i,FTransform(FRotator(WeatherMode==1?17.f:0.f,0,0),Pos,FVector(1)),false,false,true);
 }
 C->MarkRenderStateDirty();
}
void ASpaceTestWorld::BuildAmbient(bool bSurface){
 const FString Name=bSurface?TEXT("Valley"):TEXT("Orbit");
 auto* Wave=LoadObject<USoundWave>(nullptr,*(Generated+TEXT("Audio/")+Name+TEXT(".")+Name));
 if(!Wave){UE_LOG(LogTemp,Warning,TEXT("Missing native ambient loop %s"),*Name);return;}
 AmbientAudio=NewObject<UAudioComponent>(this);AddInstanceComponent(AmbientAudio);AmbientAudio->SetupAttachment(GetRootComponent());AmbientAudio->bAutoActivate=false;AmbientAudio->SetSound(Wave);AmbientAudio->SetVolumeMultiplier(bSurface?.55f:.23f);AmbientAudio->RegisterComponent();AmbientAudio->Play();
}
void ASpaceTestWorld::Footstep(ASpaceTestExplorer* P,float Dt){
 if(!P||bRiding||!P->GetCharacterMovement()->IsMovingOnGround()||P->GetVelocity().Size2D()<45.f){StepClock=0;return;}
 const FVector Pos=P->GetActorLocation();float Speed=P->GetVelocity().Size2D();StepClock+=Dt;
 if(StepClock<FMath::Clamp(165.f/Speed,.24f,.60f))return;StepClock=0;
 const bool OnDeck=FMath::Abs(Pos.Y+21500)<720&&FMath::Abs(Pos.X-12000)<480;
 const bool OnStone=FMath::Abs(Pos.X-10800)<420||FMath::Abs(Pos.X-5900)<360;
 const FString Name=FString::Printf(TEXT("Step%s%d"),OnDeck?TEXT("Wood"):OnStone?TEXT("Stone"):TEXT("Grass"),StepVariant++%3);
 if(auto* Wave=LoadObject<USoundWave>(nullptr,*(Generated+TEXT("Audio/")+Name+TEXT(".")+Name)))UGameplayStatics::PlaySoundAtLocation(this,Wave,Pos-FVector(0,0,80),.55f,FMath::FRandRange(.93f,1.07f));
}
void ASpaceTestWorld::BuildWildlife(){
 if(!Catalog->HasField(TEXT("wildlife")))return;
 for(const auto& V:Catalog->GetArrayField(TEXT("wildlife"))){
  auto O=V->AsObject();const FString Kind=ReadText(O,TEXT("kind"));const int32 Count=ReadNum(O,TEXT("count"));const auto& Anchors=O->GetArrayField(TEXT("anchors"));if(Anchors.Num()==0)continue;
  for(int32 i=0;i<Count;++i){
   FAnimal A;A.Kind=Kind;A.Index=i;A.Scale=ReadNum(O,TEXT("scale"),1.);const auto& P=Anchors[i%Anchors.Num()]->AsArray();A.Anchor=UEPosition(P[0]->AsNumber(),P[1]->AsNumber(),P[2]->AsNumber());
   A.Root=NewObject<USceneComponent>(this);AddInstanceComponent(A.Root);A.Root->SetupAttachment(GetRootComponent());A.Root->SetMobility(EComponentMobility::Movable);A.Root->RegisterComponent();A.Root->SetWorldLocation(A.Anchor);A.Root->SetWorldScale3D(FVector(A.Scale));
   for(const auto& Part:O->GetArrayField(TEXT("parts"))){
    auto Q=Part->AsObject();const auto& R=Q->GetArrayField(TEXT("offset"));const FVector Local=UEPosition(R[0]->AsNumber(),R[1]->AsNumber(),-R[2]->AsNumber());
    auto* C=StaticPart(ReadNum(Q,TEXT("mesh")),FString::Printf(TEXT("M_%d"),(int32)ReadNum(Q,TEXT("material"))),FTransform(FQuat::Identity,Local),A.Root,false);
    if(C){A.Parts.Add(ReadText(Q,TEXT("role")),C);}
   }
   Animals.Add(MoveTemp(A));
  }
 }
}
void ASpaceTestWorld::TickWildlife(float Dt){
 SurfaceElapsed+=Dt;const float T=SurfaceElapsed;
 const bool Day=Hour>6.3f&&Hour<19.f;
 APawn* Player=UGameplayStatics::GetPlayerPawn(this,0);const FVector P=Player?Player->GetActorLocation():FVector::ZeroVector;
 if(AmbientAudio){const bool InCabin=FMath::Abs(P.Y+21500)<435&&FMath::Abs(P.X-12000)<285;AmbientAudio->SetVolumeMultiplier((Day?.55f:.31f)*(InCabin?.38f:1.f));}
 for(FAnimal& A:Animals){
  if(!A.Root)continue;const float Phase=A.Index*2.399963f;FVector Pos=A.Anchor,Velocity=FVector::ForwardVector;
  const bool Bird=A.Kind==TEXT("bird"),Ibex=A.Kind==TEXT("ibex"),Fire=A.Kind==TEXT("firefly"),Dragon=A.Kind==TEXT("dragonfly");
  const bool Visible=(Ibex||(WeatherMode==0&&(Fire?!Day:Day)))&&FVector::DistSquared2D(P,A.Anchor)<FMath::Square(Bird?38000.f:Ibex?17000.f:4600.f);
  A.Root->SetHiddenInGame(!Visible,true);if(!Visible)continue;
  if(Bird){const float Angle=T*.065f+A.Index*.052f,Radius=3300.f+A.Index*31.f;Pos+=FVector(FMath::Cos(Angle)*Radius,FMath::Sin(Angle)*Radius*.74f,FMath::Sin(Angle*1.7f)*260.f+(A.Index%4)*70.f);Velocity=FVector(-FMath::Sin(Angle),FMath::Cos(Angle)*.74f,0);}
  else if(Ibex){const float Near=FVector::Dist2D(P,A.Root->GetComponentLocation());const float Angle=T*(Near<550.f?.46f:.09f)+Phase;Pos+=FVector(FMath::Cos(Angle)*520.f,FMath::Sin(Angle)*360.f,0);Velocity=FVector(-FMath::Sin(Angle),FMath::Cos(Angle),0);FHitResult Hit;if(GetWorld()->LineTraceSingleByChannel(Hit,Pos+FVector(0,0,2600),Pos-FVector(0,0,2600),ECC_Visibility))Pos.Z=Hit.ImpactPoint.Z;
   for(const auto& Key:{TEXT("legLF"),TEXT("legRF"),TEXT("legLB"),TEXT("legRB")})if(auto** Part=A.Parts.Find(Key)){const float Off=(FString(Key).Contains(TEXT("LF"))||FString(Key).Contains(TEXT("RB")))?0.f:PI;(*Part)->SetRelativeRotation(FRotator(FMath::Sin(T*(Near<550.f?9.f:3.f)+Off)*20.f,0,0));}
  }else{const float Angle=T*(Dragon?.9f:.75f)+Phase;Pos+=FVector(FMath::Cos(Angle)*75.f,FMath::Sin(Angle*.88f)*68.f,FMath::Sin(Angle*1.4f)*27.f);Velocity=FVector(-FMath::Sin(Angle),FMath::Cos(Angle),0);}
  A.Root->SetWorldLocationAndRotation(Pos,Velocity.Rotation());
  if(Fire)A.Root->SetWorldScale3D(FVector(.55f+.45f*FMath::Square(.5f+.5f*FMath::Sin(T*2.1f+Phase))));
  const float Flap=FMath::Sin(T*(Bird?7.3f:Dragon?31.f:17.f)+Phase)*(Bird?35.f:65.f);
  if(auto** C=A.Parts.Find(TEXT("wingL")))(*C)->SetRelativeRotation(FRotator(0,0,Flap));
  if(auto** C=A.Parts.Find(TEXT("wingR")))(*C)->SetRelativeRotation(FRotator(0,0,-Flap));
 }
}
void ASpaceTestWorld::BuildLighting(){
 Sun=NewObject<UDirectionalLightComponent>(this,TEXT("AlpineSun"));AddInstanceComponent(Sun);Sun->SetupAttachment(GetRootComponent());Sun->SetMobility(EComponentMobility::Movable);Sun->SetIntensity(85000.f);Sun->SetAtmosphereSunLight(true);Sun->SetAtmosphereSunLightIndex(0);Sun->SetLightColor(FLinearColor(1,.93,.82));Sun->RegisterComponent();
 auto* Atmos=NewObject<USkyAtmosphereComponent>(this);AddInstanceComponent(Atmos);Atmos->SetupAttachment(GetRootComponent());Atmos->RegisterComponent();
 Skylight=NewObject<USkyLightComponent>(this);AddInstanceComponent(Skylight);Skylight->SetupAttachment(GetRootComponent());Skylight->SetMobility(EComponentMobility::Movable);Skylight->SetIntensity(1.5f);Skylight->SetRealTimeCaptureEnabled(true);Skylight->RegisterComponent();
 auto* Fog=NewObject<UExponentialHeightFogComponent>(this);AddInstanceComponent(Fog);Fog->SetupAttachment(GetRootComponent());WeatherFog=Fog;Fog->SetFogDensity(.009f);Fog->SetFogHeightFalloff(.2f);Fog->SetFogInscatteringColor(FLinearColor(.57,.72,.83));Fog->SetVolumetricFog(true);Fog->RegisterComponent();
 // Real warm practical fixtures imported from the architecture authoring pipeline.
 if(Catalog->HasField(TEXT("architecturalLights")))for(const auto& V:Catalog->GetArrayField(TEXT("architecturalLights"))){
  const auto O=V->AsObject();auto* L=NewObject<UPointLightComponent>(this);AddInstanceComponent(L);L->SetupAttachment(GetRootComponent());L->SetMobility(EComponentMobility::Movable);L->SetIntensityUnits(ELightUnits::Lumens);L->SetIntensity(ReadNum(O,TEXT("intensity")));L->SetAttenuationRadius(ReadNum(O,TEXT("radius"))*Cm);L->SetLightColor(FLinearColor(1.f,.68f,.41f));L->SetSourceRadius(12.f);L->RegisterComponent();L->SetWorldLocation(UEPosition(ReadNum(O,TEXT("x")),ReadNum(O,TEXT("y")),ReadNum(O,TEXT("z"))));
 }
 auto* Clouds=NewObject<UVolumetricCloudComponent>(this);AddInstanceComponent(Clouds);Clouds->SetupAttachment(GetRootComponent());Clouds->RegisterComponent();
 auto* Post=NewObject<UPostProcessComponent>(this);AddInstanceComponent(Post);Post->SetupAttachment(GetRootComponent());Post->bUnbound=true;Post->Settings.bOverride_BloomIntensity=true;Post->Settings.BloomIntensity=.28f;Post->Settings.bOverride_AutoExposureBias=true;Post->Settings.AutoExposureBias=.20f;Post->Settings.bOverride_VignetteIntensity=true;Post->Settings.VignetteIntensity=.11f;Post->RegisterComponent();
}
void ASpaceTestWorld::SetHour(float H){Hour=H;if(!Sun)return;const float A=(Hour-6)*15.f;Sun->SetWorldRotation(FRotator(-A,135,0));Sun->SetIntensity((WeatherMode==0?85000.f:WeatherMode==1?9500.f:24000.f)*FMath::Clamp(FMath::Sin(FMath::DegreesToRadians(A))*1.3f,.0f,1.f));Sun->SetLightColor(FLinearColor::LerpUsingHSV(FLinearColor(1,.53,.25),FLinearColor(1,.95,.85),FMath::Clamp(FMath::Sin(FMath::DegreesToRadians(A))*2.f,0.f,1.f)));}
void ASpaceTestWorld::Interact(ASpaceTestExplorer* P){
 if(!bSurfaceWorld||!P||!Catalog)return;
 if(bRiding){bRiding=false;P->SetActorLocation(ScooterRoot->GetComponentLocation()+ScooterRoot->GetRightVector()*100.f+FVector(0,0,95.f));return;}
 if(FVector::Dist2D(P->GetActorLocation(),ScooterRoot->GetComponentLocation())<350){bRiding=true;DriveSpeed=0;return;}
 for(const auto& V:Catalog->GetArrayField(TEXT("pickups"))){const auto O=V->AsObject();FString Id=ReadText(O,TEXT("id"));if(Collected.Contains(Id))continue;FVector Pos=UEPosition(ReadNum(O,TEXT("x")),ReadNum(O,TEXT("height")),-ReadNum(O,TEXT("z")));if(FVector::Dist2D(P->GetActorLocation(),Pos)<250){
  const FString Item=ReadText(O,TEXT("item"));int32 Total=0;for(auto& KV:Inventory)Total+=KV.Value;int32 Count=ReadNum(O,TEXT("count"),1);if(Total+Count>12){Nearby=TEXT("Mochila cheia");return;}Collected.Add(Id);Inventory.FindOrAdd(Item)+=Count;
  if(auto* A=PickupMeshes.Find(TEXT("earth-pickup-")+Id))for(auto* C:*A)C->SetVisibility(false);Nearby=TEXT("Recolhido: ")+ReadText(O,TEXT("label"));return;
 }}
 for(const auto& V:Catalog->GetArrayField(TEXT("waypoints"))){auto O=V->AsObject();const FVector Pos=UEPosition(ReadNum(O,TEXT("x")),0,-ReadNum(O,TEXT("z")));if(FVector::Dist2D(P->GetActorLocation(),Pos)<900){Surveyed.Add(ReadText(O,TEXT("id")));SurveyedCount=Surveyed.Num();}}
}
void ASpaceTestWorld::ToggleLantern(ASpaceTestExplorer* P){if(P&&Inventory.FindRef(TEXT("lantern"))>0){bLantern=!bLantern;P->Lantern->SetVisibility(bLantern);}}
void ASpaceTestWorld::UpdateSurface(ASpaceTestExplorer* P,const FVector2D& Move,float Dt){
 if(!P||!Catalog)return;Footstep(P,Dt);Nearby.Empty();
 if(bRiding){DriveSpeed=FMath::FInterpTo(DriveSpeed,Move.Y*1250,Dt,2.8f);auto* Controller=P->GetController();if(Controller){FRotator R=Controller->GetControlRotation();R.Yaw+=Move.X*80*Dt;Controller->SetControlRotation(R);}P->GetCharacterMovement()->MaxWalkSpeed=1250;P->AddMovementInput(P->GetActorForwardVector(),DriveSpeed/1250);ScooterRoot->SetWorldLocationAndRotation(P->GetActorLocation()-FVector(0,0,89),FRotator(0,P->GetActorRotation().Yaw,0));}
 else if(FVector::Dist2D(P->GetActorLocation(),ScooterRoot->GetComponentLocation())<350)Nearby=TEXT("Scooter - montar");
 for(const auto& V:Catalog->GetArrayField(TEXT("pickups"))){auto O=V->AsObject();if(!Collected.Contains(ReadText(O,TEXT("id")))&&FVector::Dist2D(P->GetActorLocation(),UEPosition(ReadNum(O,TEXT("x")),0,-ReadNum(O,TEXT("z"))))<250)Nearby=TEXT("Recolher ")+ReadText(O,TEXT("label"));}
 if(Nearby.IsEmpty())for(const auto& V:Catalog->GetArrayField(TEXT("waypoints"))){auto O=V->AsObject();if(FVector::Dist2D(P->GetActorLocation(),UEPosition(ReadNum(O,TEXT("x")),0,-ReadNum(O,TEXT("z"))))<900)Nearby=ReadText(O,TEXT("label"))+(Surveyed.Contains(ReadText(O,TEXT("id")))?TEXT(" - visitado"):TEXT(" - investigar"));}
 if(P->GetActorLocation().Z<-3500||FMath::Abs(P->GetActorLocation().X)>114000||FMath::Abs(P->GetActorLocation().Y)>114000){bRiding=false;P->TeleportTo(SpawnPoint,FRotator::ZeroRotator);}
}

void ASpaceTestWorld::BuildOrbit(){
 const int32 Sphere=ReadNum(Catalog,TEXT("sphereMesh")),Ring=ReadNum(Catalog,TEXT("ringMesh"));
 for(const auto& V:Catalog->GetArrayField(TEXT("bodies"))){
  const auto O=V->AsObject();FBody B;B.Id=ReadText(O,TEXT("id"));B.Name=ReadText(O,TEXT("name"));B.Info=ReadText(O,TEXT("category"))+TEXT(" | ")+ReadText(O,TEXT("diameter"))+TEXT(" | ")+ReadText(O,TEXT("temp"));B.Radius=ReadNum(O,TEXT("radius"));B.Distance=ReadNum(O,TEXT("distance"));B.Eccentricity=ReadNum(O,TEXT("eccentricity"));B.Period=ReadNum(O,TEXT("period"));B.Inclination=ReadNum(O,TEXT("inclination"));B.Tilt=ReadNum(O,TEXT("axialTilt"));B.Sidereal=ReadNum(O,TEXT("siderealHours"),24);Bodies.Add(B);
  auto* Planet=StaticPart(Sphere,TEXT("M_Planet_")+B.Id,FTransform(FQuat::Identity,FVector::ZeroVector,FVector(B.Radius)));if(Planet){Planet->SetCastShadow(false);}Planets.Add(Planet);
  if(ReadBool(O,TEXT("hasRings"))){auto* R=StaticPart(Ring,TEXT("M_Rings"),FTransform(FRotator(0,0,B.Tilt),FVector::ZeroVector,FVector(B.Radius)));AxialExtras.Add(R);}else AxialExtras.Add(nullptr);
  if(B.Id==TEXT("earth")){EarthClouds=StaticPart(Sphere,TEXT("M_EarthClouds"),FTransform(FQuat::Identity,FVector::ZeroVector,FVector(B.Radius*1.012)));EarthGlow=StaticPart(Sphere,TEXT("M_Atmosphere"),FTransform(FQuat::Identity,FVector::ZeroVector,FVector(B.Radius*1.035)));if(EarthClouds)EarthClouds->SetCastShadow(false);if(EarthGlow)EarthGlow->SetCastShadow(false);if(Planet)EarthMaterial=Planet->CreateDynamicMaterialInstance(0);}
 }
 // The original orbital display radii, eccentricity and inclination are used;
 // world scale is centimetres, not astronomical physical scale.
}
void ASpaceTestWorld::BuildOrbitLighting(){
 BuildAmbient(false);
 const int32 Sphere=ReadNum(Catalog,TEXT("sphereMesh"));
 auto* Stars=StaticPart(Sphere,TEXT("M_Stars"),FTransform(FQuat::Identity,FVector::ZeroVector,FVector(16000)));if(Stars)Stars->SetCastShadow(false);
 auto* Post=NewObject<UPostProcessComponent>(this);AddInstanceComponent(Post);Post->SetupAttachment(GetRootComponent());Post->bUnbound=true;Post->Settings.bOverride_BloomIntensity=true;Post->Settings.BloomIntensity=.75f;Post->Settings.bOverride_AutoExposureBias=true;Post->Settings.AutoExposureBias=-.65f;Post->RegisterComponent();
}
void ASpaceTestWorld::Tick(float Dt){
 Super::Tick(Dt);if(bSurfaceWorld){TickWildlife(Dt);TickWeather(Dt);return;}if(Bodies.Num()==0)return;if(!bPaused)Elapsed+=Dt*OrbitRate;
 for(int32 I=0;I<Bodies.Num();++I){const auto& B=Bodies[I];if(!Planets.IsValidIndex(I)||!Planets[I])continue;
  const double A=I*1.7+(B.Period>0?Elapsed*6.6667/B.Period*2*PI:0),R=B.Distance*(1-B.Eccentricity*B.Eccentricity)/(1+B.Eccentricity*FMath::Cos(A));
  FVector Pos=FRotator(0,0,B.Inclination).RotateVector(FVector(R*FMath::Sin(A)*Cm,R*FMath::Cos(A)*Cm,0));if(B.Id==TEXT("moon")&&Planets.IsValidIndex(3)&&Planets[3])Pos+=Planets[3]->GetComponentLocation();
  const double Spin=Elapsed*360/FMath::Max(1.,FMath::Abs(B.Sidereal))*FMath::Sign(B.Sidereal);
  Planets[I]->SetWorldLocationAndRotation(Pos,FRotator(0,Spin,B.Tilt));if(AxialExtras.IsValidIndex(I)&&AxialExtras[I])AxialExtras[I]->SetWorldLocationAndRotation(Pos,FRotator(0,0,B.Tilt));
  if(auto* D=Cast<UMaterialInstanceDynamic>(Planets[I]->GetMaterial(0)))D->SetVectorParameterValue(TEXT("SunPosition"),FLinearColor(0,0,0,1));
  if(B.Id==TEXT("earth")){if(EarthClouds)EarthClouds->SetWorldLocationAndRotation(Pos,FRotator(0,Spin*1.18,B.Tilt));if(EarthGlow)EarthGlow->SetWorldLocation(Pos);}
 }
 if(Bodies.IsValidIndex(Selected)){BodyLabel=Bodies[Selected].Name;BodyInfo=Bodies[Selected].Info;}
}
void ASpaceTestWorld::SelectBody(int32 Delta){if(Bodies.Num()){Selected=(Selected+Delta+Bodies.Num())%Bodies.Num();ZoomFactor=3.6f;}}
void ASpaceTestWorld::SetOrbitLook(const FVector2D& Delta,float Zoom){Yaw+=Delta.X;Pitch=FMath::Clamp(Pitch+Delta.Y,-82.f,82.f);ZoomFactor=FMath::Clamp(ZoomFactor*FMath::Exp(-Zoom*.1f),1.25f,38.f);}
void ASpaceTestWorld::UpdateOrbitCamera(ASpaceTestExplorer* P){if(!P||!Planets.IsValidIndex(Selected)||!Planets[Selected])return;const FVector Center=Planets[Selected]->GetComponentLocation();const FRotator Rot(-Pitch,Yaw,0);P->SetActorLocation(Center-Rot.Vector()*Bodies[Selected].Radius*Cm*ZoomFactor);if(auto* C=P->GetController())C->SetControlRotation((Center-P->GetActorLocation()).Rotation());}
void ASpaceTestWorld::CycleRate(){OrbitRate=OrbitRate>=100?.2f:OrbitRate<1?1:OrbitRate*10;}

ASpaceTestController::ASpaceTestController(){bShowMouseCursor=true;PrimaryActorTick.bCanEverTick=true;}
int32 ASpaceTestController::Mode() const {const FString Map=GetWorld()->GetMapName();return Map.Contains(TEXT("L_Orbit"))?1:Map.Contains(TEXT("L_Expedition"))?2:0;}
void ASpaceTestController::BeginPlay(){Super::BeginPlay();SetInputMode(FInputModeGameOnly());}
void ASpaceTestController::ActionAt(const FVector2D& Point,int32 W,int32 H){
 if(W<=0||H<=0)return;const auto P=Pct(Point,W,H);const int32 ModeId=Mode();if(ModeId==0){if(Hit(P,.07,.30,.41,.56))UGameplayStatics::OpenLevel(this,TEXT("L_Orbit"));else if(Hit(P,.52,.30,.41,.56))UGameplayStatics::OpenLevel(this,TEXT("L_Expedition"));return;}
 if(Hit(P,.015,.02,.115,.09)){UGameplayStatics::OpenLevel(this,TEXT("L_Hub"));return;}if(!SpaceWorld)return;
 auto* Explorer=Cast<ASpaceTestExplorer>(GetPawn());if(ModeId==1){if(Hit(P,.64,.84,.10,.13))SpaceWorld->SelectBody(-1);else if(Hit(P,.75,.84,.10,.13))SpaceWorld->SelectBody(1);else if(Hit(P,.86,.84,.12,.13))SpaceWorld->TogglePause();else if(Hit(P,.85,.03,.13,.10))SpaceWorld->CycleRate();}
 else{if(Hit(P,.79,.70,.19,.12))SpaceWorld->Interact(Explorer);else if(Hit(P,.79,.84,.09,.13)){if(Explorer)Explorer->Jump();}else if(Hit(P,.89,.84,.09,.13))bSprint=!bSprint;else if(Hit(P,.83,.02,.15,.09))SpaceWorld->ChangeHour(2);else if(Hit(P,.83,.13,.15,.09))SpaceWorld->ToggleLantern(Explorer);else if(Hit(P,.83,.24,.15,.09))SpaceWorld->CycleWeather();}
}
void ASpaceTestController::PlayerTick(float Dt){
 Super::PlayerTick(Dt);const int32 M=Mode();int32 W,H;GetViewportSize(W,H);if(W<=0||H<=0)return;
 auto* P=Cast<ASpaceTestExplorer>(GetPawn());if(!P)return;
 FVector2D Look=FVector2D::ZeroVector,Move=FVector2D::ZeroVector;float Zoom=0;int32 TouchCount=0;FVector2D First,Second;
 for(int32 I=0;I<10;I++){float X,Y;bool Press;GetInputTouchState(static_cast<ETouchIndex::Type>(I),X,Y,Press);const FVector2D Pos(X,Y);if(Press){if(TouchCount==0)First=Pos;else if(TouchCount==1)Second=Pos;++TouchCount;
  if(!bTouch[I]){const FVector2D F=Pct(Pos,W,H);ActionAt(Pos,W,H);if(M==2&&F.X<.43&&F.Y>.28){MoveFinger=I;MoveOrigin=Pos;}else if(F.Y>.12&&F.Y<.68&&LookFinger<0)LookFinger=I;}
  if(I==MoveFinger)Move=(Pos-MoveOrigin)/FMath::Max(65.f,W*.075f);if(I==LookFinger&&bTouch[I])Look+=(Pos-LastTouch[I])*(150.f/W);
 }else{if(I==MoveFinger)MoveFinger=-1;if(I==LookFinger)LookFinger=-1;}
 bTouch[I]=Press;LastTouch[I]=Pos;}
 if(TouchCount==2&&M==1){const float Dist=FVector2D::Distance(First,Second);if(LastPinch>0)Zoom=(Dist-LastPinch)*.045f;LastPinch=Dist;Look=FVector2D::ZeroVector;}else LastPinch=0;
 if(TouchCount==0){float X,Y;GetMousePosition(X,Y);FVector2D Pos(X,Y);const bool Down=IsInputKeyDown(EKeys::LeftMouseButton);if(Down&&!bLastMouse)ActionAt(Pos,W,H);if(Down&&bLastMouse)Look=(Pos-LastMouse)*(160.f/W);LastMouse=Pos;bLastMouse=Down;
  Move.X=(IsInputKeyDown(EKeys::D)?1:0)-(IsInputKeyDown(EKeys::A)?1:0);Move.Y=(IsInputKeyDown(EKeys::W)?1:0)-(IsInputKeyDown(EKeys::S)?1:0);
  if(WasInputKeyJustPressed(EKeys::Escape)&&M!=0){UGameplayStatics::OpenLevel(this,TEXT("L_Hub"));return;}
  if(SpaceWorld){if(WasInputKeyJustPressed(EKeys::E))SpaceWorld->Interact(P);if(WasInputKeyJustPressed(EKeys::F))SpaceWorld->ToggleLantern(P);if(M==2&&WasInputKeyJustPressed(EKeys::C))SpaceWorld->CycleWeather();if(M==1){if(WasInputKeyJustPressed(EKeys::Left))SpaceWorld->SelectBody(-1);if(WasInputKeyJustPressed(EKeys::Right))SpaceWorld->SelectBody(1);Zoom=GetInputAnalogKeyState(EKeys::MouseWheelAxis)*4;}}
 }
 if(M==0||!SpaceWorld)return;
 if(M==1){SpaceWorld->SetOrbitLook(Look,Zoom);SpaceWorld->UpdateOrbitCamera(P);return;}
 if(Move.SizeSquared()>1.f)Move.Normalize();Joystick=Move;FRotator R=GetControlRotation();R.Yaw+=Look.X;R.Pitch=FMath::ClampAngle(R.Pitch+Look.Y,-83,83);SetControlRotation(R);
 if(!SpaceWorld->bRiding){P->GetCharacterMovement()->MaxWalkSpeed=(bSprint||IsInputKeyDown(EKeys::LeftShift))?690:360;P->AddMovementInput(FRotationMatrix(FRotator(0,R.Yaw,0)).GetUnitAxis(EAxis::X),Move.Y);P->AddMovementInput(FRotationMatrix(FRotator(0,R.Yaw,0)).GetUnitAxis(EAxis::Y),Move.X);if(WasInputKeyJustPressed(EKeys::SpaceBar))P->Jump();}
 SpaceWorld->UpdateSurface(P,Move,Dt);
}
ASpaceTestGameMode::ASpaceTestGameMode(){DefaultPawnClass=ASpaceTestExplorer::StaticClass();PlayerControllerClass=ASpaceTestController::StaticClass();HUDClass=ASpaceTestHUD::StaticClass();}
void ASpaceTestGameMode::StartPlay(){
 Super::StartPlay();auto* C=Cast<ASpaceTestController>(UGameplayStatics::GetPlayerController(this,0));if(!C)return;auto* P=Cast<ASpaceTestExplorer>(C->GetPawn());if(!P){P=GetWorld()->SpawnActor<ASpaceTestExplorer>();if(P)C->Possess(P);}if(!P)return;
 const int32 M=C->Mode();if(M==0){P->GetCharacterMovement()->DisableMovement();P->SetActorEnableCollision(false);P->Camera->SetRelativeLocation(FVector::ZeroVector);return;}
 C->SpaceWorld=GetWorld()->SpawnActor<ASpaceTestWorld>();
 if(!C->SpaceWorld||!C->SpaceWorld->Setup(M==2))return;
 if(M==2){P->SetActorLocation(C->SpaceWorld->SpawnPoint);C->SetControlRotation(FRotator(-13.75f,58.44f,0));}
 else{P->GetCharacterMovement()->DisableMovement();P->SetActorEnableCollision(false);P->Camera->SetRelativeLocation(FVector::ZeroVector);C->SpaceWorld->UpdateOrbitCamera(P);}
}

void ASpaceTestHUD::DrawHUD(){
 Super::DrawHUD();if(!Canvas)return;const float W=Canvas->ClipX,H=Canvas->ClipY;auto* C=Cast<ASpaceTestController>(GetOwningPlayerController());if(!C)return;const int32 M=C->Mode();auto* World=C->SpaceWorld.Get();const float Scale=FMath::Clamp(W/1250.f,.65f,2.4f);
 const FLinearColor Ink(.88,.94,.98,1),Accent(.32,.80,.85,1),Panel(.014,.027,.045,.86);
 auto Rect=[&](float X,float Y,float RW,float RH,const FLinearColor& Col){DrawRect(Col,X*W,Y*H,RW*W,RH*H);};
 auto Text=[&](const FString& S,float X,float Y,float Size=1.f,FLinearColor Col=FLinearColor::White){DrawText(S,Col,W*X,H*Y,GEngine->GetMediumFont(),Scale*Size,false);};
 auto Button=[&](const FString& S,float X,float Y,float RW,float RH){Rect(X,Y,RW,RH,Panel);Rect(X,Y,RW,.004,Accent);Text(S,X+.012,Y+.017,.86f,Ink);};
 if(M==0){Rect(0,0,1,1,FLinearColor(.018,.029,.049,1));Text(TEXT("SPACE TEST"),.07,.075,2.5f,Ink);Text(TEXT("Dois mundos. Uma expedicao."),.072,.21,1.0f,Accent);Rect(.07,.30,.41,.56,Panel);Rect(.52,.30,.41,.56,Panel);Text(TEXT("OBSERVATORIO SOLAR"),.10,.37,1.55f,Accent);Text(TEXT("Planetas, orbitas e atmosferas"),.10,.49,1.f,Ink);Text(TEXT("EXPLORACAO ALPINA"),.55,.37,1.55f,Accent);Text(TEXT("Primeira pessoa, estações e trilhas"),.55,.49,1.f,Ink);Button(TEXT("ENTRAR"),.10,.70,.35,.09);Button(TEXT("ENTRAR"),.55,.70,.35,.09);return;}
 Button(TEXT("VOLTAR"),.015,.02,.115,.09);
 if(!World){Text(TEXT("Carregando dados..."),.37,.08);return;}
 if(M==1){Text(World->BodyLabel,.155,.028,1.8f,Ink);Rect(.018,.85,.58,.12,Panel);Text(World->BodyInfo,.035,.878,.78f,Ink);Button(TEXT("<"),.64,.84,.10,.13);Button(TEXT(">"),.75,.84,.10,.13);Button(World->bPaused?TEXT("PLAY"):TEXT("PAUSE"),.86,.84,.12,.13);Button(FString::Printf(TEXT("%.1fx"),World->OrbitRate),.85,.03,.13,.10);}
 else {Text(TEXT("EXPEDIÇÃO"),.145,.025,1.35f,Ink);Text(FString::Printf(TEXT("Estações visitadas: %d / 8"),World->SurveyedCount),.146,.075,.78f,Ink);Button(FString::Printf(TEXT("%02.0fh +"),World->Hour),.83,.02,.15,.09);Button(TEXT("LANTERNA"),.83,.13,.15,.09);Button(World->WeatherMode==0?TEXT("SOL"):World->WeatherMode==1?TEXT("CHUVA"):TEXT("NEVE"),.83,.24,.15,.09);
  DrawLine(W*.5f-7,H*.5f,W*.5f+7,H*.5f,Ink,1.5f);DrawLine(W*.5f,H*.5f-7,W*.5f,H*.5f+7,Ink,1.5f);
  if(!World->Nearby.IsEmpty()){Rect(.32,.56,.36,.07,Panel);Text(World->Nearby,.34,.575,.85f,Ink);}
  Rect(.045,.70,.16,.25,FLinearColor(.02,.03,.04,.35));Rect(.11+C->Joystick.X*.045,.80-C->Joystick.Y*.065,.035,.055,FLinearColor(.55,.76,.82,.65));
  Button(World->bRiding?TEXT("DESCER"):TEXT("INTERAGIR"),.79,.70,.19,.12);Button(TEXT("PULAR"),.79,.84,.09,.13);Button(C->bSprint?TEXT("ANDAR"):TEXT("CORRER"),.89,.84,.09,.13);
 }
}
